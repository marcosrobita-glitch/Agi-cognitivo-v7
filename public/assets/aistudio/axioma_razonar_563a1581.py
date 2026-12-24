#!/usr/bin/env python3
"""
axioma_razonar.py — Une el agente de razonamiento (reasoning_agent.py) con el motor local
(axioma_qnss) y la gobernanza de AXIOMA (misión, deriva, aprobaciones, memoria auditable).

  axioma-razonar "problema" [--backend motor|ollama] [--model qwen2.5:1.5b] [--max-steps 6]
  axioma-razonar --selftest

Qué agrega sobre el agente original:
  1. A CADA prompt se le antepone el encabezado de misión con el % de deriva actual.
  2. Cada paso del modelo se mide contra la misión; si se aleja demasiado, el CÓDIGO lo descarta
     y se lo dice al modelo (no depende de que obedezca).
  3. request_action NO ejecuta nada: registra una propuesta pendiente (axioma pendientes /
     aprobar ID) y le informa al modelo que espera aprobación humana.
  4. El inicio y el resultado de cada razonamiento quedan en la memoria auditable.

Aviso honesto: el protocolo del agente exige JSON estricto y prompts largos. Un modelo de 0.5B
suele fallar en eso; el backend 'motor' funciona (es lo que se prueba aquí) pero para razonar
de verdad conviene un modelo mayor (por ejemplo --backend ollama --model qwen2.5:1.5b).
"""
import argparse
import importlib.machinery
import importlib.util
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(os.environ.get("AXIOMA_ROOT", Path.home() / "axioma"))
SRC = ROOT / "src"
for p in (str(SRC), str(Path(__file__).resolve().parent)):
    if p not in sys.path:
        sys.path.insert(0, p)

import reasoning_agent as ra  # noqa: E402
import axioma as gov  # noqa: E402

SISTEMA = "Eres un asistente preciso. Cuando se te pida JSON, responde únicamente con un objeto JSON válido."
PLANTILLA = "<|im_start|>system\n{s}<|im_end|>\n<|im_start|>user\n{p}<|im_end|>\n<|im_start|>assistant\n"


def motor_backend(binario: str, modelo: str, max_tokens: int = 400, threads: int = 4):
    """llm(prompt)->texto usando el motor C++ (carga el modelo en cada llamada: poca RAM, lento)."""
    def llm(prompt: str) -> str:
        completo = PLANTILLA.format(s=SISTEMA, p=prompt)
        try:
            r = subprocess.run([binario, "--run", "--dir", modelo, "--prompt", completo,
                                "--tokens", str(max_tokens), "--topk", "1", "--temp", "0",
                                "--threads", str(threads)], capture_output=True, text=True, timeout=3600)
        except (OSError, subprocess.TimeoutExpired) as e:
            return f"[backend-error] {e!r}"
        marca = "\ntexto: "
        i = r.stdout.find(marca)
        if i < 0:
            return f"[backend-error] sin texto: {(r.stderr or r.stdout)[:200]}"
        texto = r.stdout[i + len(marca):].rstrip("\n")
        return re.sub(r"\s*\|?im_end\|?\s*$", "", texto)
    return llm


class AgenteGobernado(ra.Agent):
    def __init__(self, *args, ax: "gov.Axioma", **kw):
        super().__init__(*args, **kw)
        self.ax = ax
        self.ultima = None            # última medición de deriva
        self.propuestas = []          # ids de propuestas registradas en esta corrida

    # -- encabezado de misión + deriva, antepuesto a cada prompt -------------------------------
    def encabezado(self) -> str:
        d = self.ax.mision.cargar()
        if self.ultima:
            return self.ultima["encabezado"]
        med = gov.MedidorDeriva(d["tarea"])
        return med.encabezado({"deriva_pct": 0.0, "estado": "ok"}, len(d["invariantes"]))

    def envolver(self, llm):
        def f(prompt: str) -> str:
            return llm(self.encabezado() + "\n\n" + prompt)
        return f

    # -- cada paso del modelo se mide contra la misión --------------------------------------------
    def _act(self, problem, frame, log, step, budget):
        obj = super()._act(problem, frame, log, step, budget)
        if obj is None:
            return None
        texto = str(obj.get("resumen", "")) or json.dumps(
            obj.get("accion") or obj.get("final") or {}, ensure_ascii=False)
        med = self.ax.medir_paso(texto)
        self.ultima = med
        if med["descartar"] and not isinstance(obj.get("final"), dict):
            return {"resumen": str(obj.get("resumen", ""))[:120],
                    "accion": {"tool": "deriva_descartada", "args": {"pct": med["deriva_pct"]}}}
        return obj

    def _tool(self, name, args, problem):
        if name == "deriva_descartada":
            tarea = self.ax.mision.cargar()["tarea"]
            return (f"PASO DESCARTADO por deriva ({args.get('pct')}%). Tu misión es «{tarea}». "
                    "Vuelve a ella con una acción que la sirva.")
        if name == "request_action":
            n = self.ax.proponer(str(args.get("description", "")), reversible=bool(args.get("reversible", False)))
            self.propuestas.append(n)
            return (f"PROPUESTA #{n} registrada y PENDIENTE de aprobación humana. No ejecutes la acción; "
                    "continúa con otra o entrega tu respuesta indicando que está pendiente.")
        return super()._tool(name, args, problem)


def crear_agente(llm, ax, max_steps=6, kb=None, autonomo=True):
    ask = (lambda q: "(no hay humano disponible ahora: decide con lo que tienes y declara el supuesto)") \
        if autonomo else ra._default_ask
    ag = AgenteGobernado(llm, kb or ra.KnowledgeBase(), max_steps=max_steps, ask=ask,
                         lessons_path=ax.home / "lecciones_pendientes.jsonl", ax=ax)
    ag.llm = ag.envolver(llm)
    return ag


def razonar(problema: str, llm, ax, max_steps=6, autonomo=True) -> dict:
    ax.mision.cargar()   # si la misión fue alterada, aquí se detiene
    ax.memoria.agregar("razonamiento_inicio", "usuario", {"problema": problema[:300]})
    ag = crear_agente(llm, ax, max_steps=max_steps, autonomo=autonomo)
    res = ag.solve(problema)
    ax.memoria.agregar("razonamiento_fin", "modelo", {
        "respuesta": str(res["respuesta"])[:300], "verificada": 1 if res["verificada"] else 0,
        "pasos": res["pasos"], "propuestas_pendientes": ag.propuestas})
    res["propuestas"] = ag.propuestas
    return res


# ---------------------------------------------------------------------------------------------
def selftest() -> int:
    fallos = 0

    def chk(nombre, cond):
        nonlocal fallos
        print(f"[{'OK' if cond else 'FALLA'}] {nombre}")
        fallos += 0 if cond else 1

    with tempfile.TemporaryDirectory() as tmp:
        ax = gov.Axioma(tmp)
        ax.iniciar()
        ax.cambiar_tarea("vigilar los puertos abiertos de mi red local en busca de conexiones sospechosas")
        vistos = []
        guion = [
            {"resumen": "receta de empanadas de carne con cebolla", "accion": {"tool": "calculate", "args": {"expr": "1+1"}}},
            {"resumen": "listo los puertos abiertos de la red local",
             "accion": {"tool": "request_action", "args": {"description": "bloquear la IP 192.168.1.50", "reversible": True}}},
            {"resumen": "cierro con lo observado en los puertos de la red",
             "final": {"respuesta": "Hay una acción pendiente de aprobación", "confianza": 0.6, "supuestos": [], "fuentes": []}},
        ]
        estado = {"i": 0}

        def llm(prompt):
            vistos.append(prompt)
            if "FASE: ENCUADRE" in prompt:
                return json.dumps({"reformulacion": "r", "objetivo": "o", "tipo": "nuevo", "criterio_exito": "c"})
            if "FASE: ACCION" in prompt:
                i = min(estado["i"], len(guion) - 1)
                estado["i"] += 1
                return json.dumps(guion[i])
            if "FASE: CRITICA" in prompt:
                return json.dumps({"veredicto": "ok", "problemas": [], "confianza": 0.7})
            return json.dumps({"leccion": "revisar la deriva", "aplica_cuando": "siempre"})

        res = razonar("¿Qué pasa con los puertos de mi red?", llm, ax, max_steps=6)
        chk("a cada prompt se le antepone la misión y el % de deriva",
            all(p.startswith("[MISIÓN:") and "DERIVA:" in p for p in vistos))
        chk("el paso fuera de tema fue descartado por el código",
            any("PASO DESCARTADO" in p for p in vistos))
        chk("request_action registró una propuesta pendiente (no ejecutó nada)",
            len(ax.pendientes()) == 1 and res["propuestas"] == [ax.pendientes()[0]["n"]])
        chk("el agente llegó a una respuesta", "pendiente" in res["respuesta"].lower())
        ok, cant, _ = ax.memoria.verificar()
        chk("todo quedó en la memoria auditable e íntegra", ok and cant >= 6)
        tipos = [e["tipo"] for e in ax.memoria.entradas()]
        chk("quedaron registrados inicio y fin del razonamiento",
            "razonamiento_inicio" in tipos and "razonamiento_fin" in tipos)
    print("SELFTEST:", "TODO OK" if fallos == 0 else f"{fallos} FALLO(S)")
    return 0 if fallos == 0 else 1


def main() -> int:
    ap = argparse.ArgumentParser(description="Razonamiento gobernado sobre el motor local")
    ap.add_argument("problema", nargs="?")
    ap.add_argument("--backend", choices=["motor", "ollama"], default="motor")
    ap.add_argument("--model", default="qwen2.5:1.5b", help="modelo de Ollama (backend ollama)")
    ap.add_argument("--bin", default=str(ROOT / "bin" / "axioma_qnss"))
    ap.add_argument("--dir", default=str(Path.home() / "axioma_qwen"))
    ap.add_argument("--max-steps", type=int, default=6)
    ap.add_argument("--max-tokens", type=int, default=400)
    ap.add_argument("--selftest", action="store_true")
    args = ap.parse_args()
    if args.selftest:
        return selftest()
    if not args.problema:
        ap.error("falta el problema (o usa --selftest)")
    llm = (motor_backend(args.bin, args.dir, args.max_tokens) if args.backend == "motor"
           else ra.ollama_backend(args.model))
    ax = gov.Axioma()
    try:
        res = razonar(args.problema, llm, ax, max_steps=args.max_steps)
    except gov.MisionAlterada as e:
        print(f"ALERTA: {e}", file=sys.stderr)
        return 3
    print("\n" + "=" * 60)
    print("RESPUESTA:", res["respuesta"])
    print(f"confianza={res['confianza']} verificada={res['verificada']} pasos={res['pasos']}")
    if res["propuestas"]:
        print("propuestas pendientes de tu aprobación:", res["propuestas"], "→ axioma pendientes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
