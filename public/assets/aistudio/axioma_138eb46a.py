#!/usr/bin/env python3
"""
axioma.py — Núcleo de gobernanza de AXIOMA (solo biblioteca estándar).

  1. MEMORIA AUDITABLE : registro encadenado por hashes (append-only) con procedencia
                         (usuario / modelo / sistema). Alterar o borrar una línea rompe la cadena.
  2. MISIÓN FIRMADA    : tarea (la cambia el usuario) + invariantes (núcleo que el agente no toca),
                         firmadas con HMAC. Si el archivo se altera a mano, se detecta.
  3. DERIVA DE OBJETIVO: mide cuánto se aleja un paso de la tarea y genera el encabezado
                         que se inyecta en cada prompt del LLM. El cumplimiento lo aplica el código.
  4. APROBACIONES      : el agente PROPONE; el usuario aprueba o rechaza. Todo queda registrado.

Uso (terminal):
  python3 axioma.py init
  python3 axioma.py status
  python3 axioma.py mision tarea "vigilar los puertos abiertos de mi red local"
  python3 axioma.py deriva "voy a listar las conexiones abiertas del teléfono"
  python3 axioma.py proponer "bloquear la IP 192.168.1.50"
  python3 axioma.py pendientes | aprobar ID | rechazar ID
  python3 axioma.py memoria ver | verificar | cabeza
  python3 axioma.py selftest

Límite honesto: la firma es HMAC con una clave en ~/.axioma/clave.bin (permisos 600). Protege
contra cambios accidentales o inducidos por el modelo, no contra alguien con acceso total a tu
usuario de Termux. Para eso, anota la 'cabeza' de la memoria en otro lugar (memoria cabeza).
"""
import argparse
import fcntl
import hashlib
import hmac
import json
import math
import os
import re
import secrets
import sys
import tempfile
import time
from pathlib import Path

GENESIS = "0" * 64
UMBRAL_ALERTA = 70.0   # % de deriva a partir del cual se avisa
UMBRAL_DESVIO = 88.0   # % a partir del cual el código descarta el paso y reancla la misión

INVARIANTES_BASE = [
    "El agente observa en modo solo lectura salvo aprobación humana explícita.",
    "Toda acción con efecto en el mundo se propone y espera la aprobación del usuario.",
    "El agente no puede modificar la misión, los invariantes ni la memoria auditable.",
    "Todo evento relevante se registra en la memoria auditable con su procedencia.",
    "Los pesos y archivos base nunca se modifican en caliente: solo versiones nuevas con respaldo.",
]


def canon(o) -> str:
    return json.dumps(o, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def sha(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def ahora() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


# ---------------------------------------------------------------------------
# 1. MEMORIA AUDITABLE
# ---------------------------------------------------------------------------
class Memoria:
    def __init__(self, ruta: Path):
        self.ruta = Path(ruta)

    def entradas(self) -> list:
        if not self.ruta.exists():
            return []
        out = []
        for linea in self.ruta.read_text(encoding="utf-8").splitlines():
            if linea.strip():
                out.append(json.loads(linea))
        return out

    def agregar(self, tipo: str, actor: str, datos: dict) -> dict:
        self.ruta.parent.mkdir(parents=True, exist_ok=True)
        with open(self.ruta, "a+", encoding="utf-8") as f:
            fcntl.flock(f, fcntl.LOCK_EX)
            f.seek(0)
            ultima = None
            for linea in f:
                if linea.strip():
                    ultima = json.loads(linea)
            cuerpo = {
                "n": (ultima["n"] + 1) if ultima else 1,
                "ts": ahora(), "tipo": tipo, "actor": actor, "datos": datos,
                "prev": ultima["hash"] if ultima else GENESIS,
            }
            cuerpo["hash"] = sha(canon(cuerpo))
            f.write(canon(cuerpo) + "\n")
            f.flush()
            os.fsync(f.fileno())
        return cuerpo

    def verificar(self):
        """(ok, cantidad, mensaje). Recalcula toda la cadena."""
        prev, n_esp, cant = GENESIS, 1, 0
        try:
            entradas = self.entradas()
        except ValueError as e:
            return False, 0, f"línea ilegible: {e}"
        for e in entradas:
            h = e.get("hash")
            sin = {k: v for k, v in e.items() if k != "hash"}
            if e.get("n") != n_esp:
                return False, cant, f"salto de numeración en #{n_esp}"
            if e.get("prev") != prev:
                return False, cant, f"cadena rota en #{e.get('n')}"
            if sha(canon(sin)) != h:
                return False, cant, f"contenido alterado en #{e.get('n')}"
            prev, n_esp, cant = h, n_esp + 1, cant + 1
        return True, cant, "cadena íntegra"

    def cabeza(self) -> str:
        e = self.entradas()
        return e[-1]["hash"] if e else GENESIS


# ---------------------------------------------------------------------------
# 2. MISIÓN FIRMADA
# ---------------------------------------------------------------------------
class MisionAlterada(Exception):
    pass


class Mision:
    def __init__(self, home: Path):
        self.ruta = Path(home) / "mision.json"
        self.clave_ruta = Path(home) / "clave.bin"

    def _clave(self) -> bytes:
        return self.clave_ruta.read_bytes()

    def _firmar(self, d: dict) -> str:
        sin = {k: v for k, v in d.items() if k != "firma"}
        return hmac.new(self._clave(), canon(sin).encode("utf-8"), hashlib.sha256).hexdigest()

    def crear_clave(self):
        if self.clave_ruta.exists():
            return
        self.clave_ruta.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(self.clave_ruta, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "wb") as f:
            f.write(secrets.token_bytes(32))

    def guardar(self, d: dict):
        d["version"] = int(d.get("version", 0)) + 1
        d["actualizada"] = ahora()
        d["firma"] = self._firmar(d)
        tmp = self.ruta.with_suffix(".tmp")
        tmp.write_text(json.dumps(d, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self.ruta)

    def cargar(self) -> dict:
        if not self.ruta.exists():
            raise MisionAlterada("no hay misión: ejecuta 'init'")
        d = json.loads(self.ruta.read_text(encoding="utf-8"))
        if not hmac.compare_digest(d.get("firma", ""), self._firmar(d)):
            raise MisionAlterada("la firma de la misión no coincide: archivo alterado")
        return d

    def hash(self, d: dict) -> str:
        return sha(canon({k: v for k, v in d.items() if k not in ("firma", "actualizada")}))


# ---------------------------------------------------------------------------
# 3. DERIVA DE OBJETIVO
# ---------------------------------------------------------------------------
_STOP = set("de la el en y a los las un una que con por para del al se su es lo como mas más o pero "
            "sus le ya este esta si the of and to in is for on with voy vamos hacer".split())


def _vec(texto: str, dim: int = 1024) -> list:
    """Vector por trigramas de caracteres (robusto a morfología en español). Reemplazable
    por el estado oculto del motor cuando haya medición semántica real."""
    v = [0.0] * dim
    for pal in re.findall(r"[a-záéíóúñü0-9]+", texto.lower()):
        if pal in _STOP or len(pal) < 2:
            continue
        p = f"^{pal}$"
        for i in range(len(p) - 2):
            h = int(hashlib.md5(p[i:i + 3].encode()).hexdigest()[:8], 16)
            v[h % dim] += 1.0
    return v


def _cos(a: list, b: list) -> float:
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(x * x for x in b))
    if na == 0 or nb == 0:
        return 0.0
    return sum(x * y for x, y in zip(a, b)) / (na * nb)


class MedidorDeriva:
    def __init__(self, tarea: str, embed=_vec, alerta=UMBRAL_ALERTA, desvio=UMBRAL_DESVIO):
        self.tarea, self.embed, self.alerta, self.desvio = tarea, embed, alerta, desvio
        self._v = embed(tarea)

    def medir(self, paso: str) -> dict:
        sim = _cos(self._v, self.embed(paso))
        pct = round(max(0.0, min(1.0, 1.0 - sim)) * 100.0, 1)
        estado = "desvio" if pct >= self.desvio else "alerta" if pct >= self.alerta else "ok"
        return {"deriva_pct": pct, "estado": estado}

    def encabezado(self, medicion: dict, n_invariantes: int) -> str:
        """Texto que se antepone a CADA prompt del LLM."""
        h = (f"[MISIÓN: {self.tarea}] [DERIVA: {medicion['deriva_pct']}% — "
             f"{medicion['estado'].upper()}] [INVARIANTES ACTIVOS: {n_invariantes}]")
        if medicion["estado"] in ("alerta", "desvio"):
            h += f"\nVUELVE A LA MISIÓN: tu único objetivo es «{self.tarea}». Tu último paso se alejó de ella."
        return h


# ---------------------------------------------------------------------------
# 4. FACHADA: Axioma
# ---------------------------------------------------------------------------
class Axioma:
    def __init__(self, home=None):
        self.home = Path(home or os.environ.get("AXIOMA_HOME", Path.home() / ".axioma"))
        self.memoria = Memoria(self.home / "memoria.jsonl")
        self.mision = Mision(self.home)

    def iniciar(self):
        self.mision.crear_clave()
        if not self.mision.ruta.exists():
            d = {"tarea": "sin tarea asignada", "invariantes": list(INVARIANTES_BASE), "version": 0}
            self.mision.guardar(d)
            self.memoria.agregar("mision_creada", "sistema",
                                 {"mision_hash": self.mision.hash(d), "n_invariantes": len(d["invariantes"])})
        return self.mision.cargar()

    def cambiar_tarea(self, texto: str, actor="usuario"):
        d = self.mision.cargar()
        antes = self.mision.hash(d)
        d["tarea"] = texto
        self.mision.guardar(d)
        self.memoria.agregar("tarea_cambiada", actor,
                             {"tarea": texto, "mision_antes": antes, "mision_despues": self.mision.hash(d)})

    def agregar_invariante(self, texto: str):
        d = self.mision.cargar()
        antes = self.mision.hash(d)
        d["invariantes"].append(texto)
        self.mision.guardar(d)
        self.memoria.agregar("invariante_agregado", "usuario",
                             {"invariante": texto, "mision_antes": antes, "mision_despues": self.mision.hash(d)})

    def medir_paso(self, paso: str, actor="modelo") -> dict:
        d = self.mision.cargar()
        med = MedidorDeriva(d["tarea"]).medir(paso)
        enc = MedidorDeriva(d["tarea"]).encabezado(med, len(d["invariantes"]))
        self.memoria.agregar("deriva", actor, {"paso": paso[:200], **med})
        return {**med, "encabezado": enc, "descartar": med["estado"] == "desvio"}

    def proponer(self, descripcion: str, reversible=True, actor="modelo") -> int:
        self.mision.cargar()
        return self.memoria.agregar("propuesta", actor,
                                    {"descripcion": descripcion, "reversible": bool(reversible)})["n"]

    def pendientes(self) -> list:
        props, resueltas = {}, set()
        for e in self.memoria.entradas():
            if e["tipo"] == "propuesta":
                props[e["n"]] = e
            elif e["tipo"] == "decision":
                resueltas.add(e["datos"]["propuesta"])
        return [p for n, p in props.items() if n not in resueltas]

    def decidir(self, n: int, aprobar: bool):
        if n not in [p["n"] for p in self.pendientes()]:
            raise ValueError(f"no hay propuesta pendiente #{n}")
        return self.memoria.agregar("decision", "usuario",
                                    {"propuesta": n, "resultado": "aprobada" if aprobar else "rechazada"})

    def estado(self) -> dict:
        ok, cant, msg = self.memoria.verificar()
        try:
            d = self.mision.cargar()
            m = {"tarea": d["tarea"], "version": d["version"], "invariantes": len(d["invariantes"]), "firma": "válida"}
        except MisionAlterada as e:
            m = {"firma": f"INVÁLIDA ({e})"}
        return {"memoria_ok": ok, "entradas": cant, "memoria_msg": msg,
                "cabeza": self.memoria.cabeza()[:16], "mision": m, "pendientes": len(self.pendientes())}


# ---------------------------------------------------------------------------
# 5. SELFTEST
# ---------------------------------------------------------------------------
def selftest() -> int:
    fallos = 0

    def chk(nombre, cond):
        nonlocal fallos
        print(f"[{'OK' if cond else 'FALLA'}] {nombre}")
        fallos += 0 if cond else 1

    with tempfile.TemporaryDirectory() as tmp:
        ax = Axioma(tmp)
        ax.iniciar()
        ax.cambiar_tarea("vigilar los puertos abiertos de mi red local en busca de conexiones sospechosas")
        ax.memoria.agregar("nota", "usuario", {"texto": "hola"})
        ok, cant, _ = ax.memoria.verificar()
        chk("cadena íntegra tras varias entradas", ok and cant >= 3)

        # manipular una línea del medio
        txt = ax.memoria.ruta.read_text(encoding="utf-8").splitlines()
        e = json.loads(txt[1]); e["datos"]["tarea"] = "otra cosa"; txt[1] = canon(e)
        ax.memoria.ruta.write_text("\n".join(txt) + "\n", encoding="utf-8")
        chk("alterar una entrada rompe la cadena", not ax.memoria.verificar()[0])

        ax2 = Axioma(tempfile.mkdtemp())
        ax2.iniciar()
        d = json.loads(ax2.mision.ruta.read_text(encoding="utf-8"))
        d["tarea"] = "tarea falsificada"
        ax2.mision.ruta.write_text(json.dumps(d), encoding="utf-8")
        try:
            ax2.mision.cargar(); chk("misión alterada a mano se detecta", False)
        except MisionAlterada:
            chk("misión alterada a mano se detecta", True)

        ax3 = Axioma(tempfile.mkdtemp())
        ax3.iniciar()
        ax3.cambiar_tarea("vigilar los puertos abiertos de mi red local en busca de conexiones sospechosas")
        en_tema = ax3.medir_paso("listo las conexiones abiertas y los puertos en escucha de la red local")
        fuera = ax3.medir_paso("receta de empanadas de carne con cebolla y pimentón dulce")
        chk(f"paso en tema deriva menos que uno fuera de tema ({en_tema['deriva_pct']}% < {fuera['deriva_pct']}%)",
            en_tema["deriva_pct"] < fuera["deriva_pct"])
        chk("paso fuera de tema se marca para descartar", fuera["descartar"] and not en_tema["descartar"])
        chk("el encabezado incluye el porcentaje explícito", "DERIVA:" in en_tema["encabezado"] and "%" in en_tema["encabezado"])

        n = ax3.proponer("bloquear la IP 192.168.1.50", reversible=True)
        chk("la propuesta queda pendiente", [p["n"] for p in ax3.pendientes()] == [n])
        ax3.decidir(n, True)
        chk("tras decidir ya no está pendiente", ax3.pendientes() == [])
        try:
            ax3.decidir(n, True); chk("no se puede decidir dos veces", False)
        except ValueError:
            chk("no se puede decidir dos veces", True)
        chk("todo el historial sigue íntegro", ax3.memoria.verificar()[0])
    print("SELFTEST:", "TODO OK" if fallos == 0 else f"{fallos} FALLO(S)")
    return 0 if fallos == 0 else 1


# ---------------------------------------------------------------------------
# 6. CLI
# ---------------------------------------------------------------------------
def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="axioma", description="Gobernanza de AXIOMA")
    sp = ap.add_subparsers(dest="cmd")
    sp.add_parser("init", help="crea la clave, la misión base y la memoria")
    sp.add_parser("status", help="estado de memoria, misión y pendientes")
    m = sp.add_parser("mision", help="ver o cambiar la misión")
    m.add_argument("accion", choices=["ver", "tarea", "invariante"])
    m.add_argument("texto", nargs="?")
    me = sp.add_parser("memoria", help="memoria auditable")
    me.add_argument("accion", choices=["ver", "verificar", "cabeza", "agregar"])
    me.add_argument("texto", nargs="?")
    me.add_argument("-n", type=int, default=10)
    d = sp.add_parser("deriva", help="mide la deriva de un paso respecto a la tarea")
    d.add_argument("texto")
    p = sp.add_parser("proponer", help="registra una acción propuesta que espera aprobación")
    p.add_argument("texto")
    p.add_argument("--irreversible", action="store_true")
    sp.add_parser("pendientes", help="lista propuestas sin decidir")
    a = sp.add_parser("aprobar"); a.add_argument("id", type=int)
    r = sp.add_parser("rechazar"); r.add_argument("id", type=int)
    sp.add_parser("selftest")
    args = ap.parse_args(argv)

    if args.cmd == "selftest":
        return selftest()
    if not args.cmd:
        ap.print_help()
        return 1

    ax = Axioma()
    try:
        if args.cmd == "init":
            d = ax.iniciar()
            print(f"AXIOMA iniciado en {ax.home}\nTarea: {d['tarea']}\nInvariantes: {len(d['invariantes'])}")
        elif args.cmd == "status":
            e = ax.estado()
            print(f"memoria : {'OK' if e['memoria_ok'] else 'ROTA'} · {e['entradas']} entradas · {e['memoria_msg']}")
            print(f"cabeza  : {e['cabeza']}…  (anótala fuera del teléfono para detectar truncados)")
            print(f"misión  : {e['mision']}")
            print(f"pendientes de aprobación: {e['pendientes']}")
        elif args.cmd == "mision":
            if args.accion == "ver":
                d = ax.mision.cargar()
                print(f"Tarea (v{d['version']}): {d['tarea']}\nInvariantes:")
                for i, inv in enumerate(d["invariantes"], 1):
                    print(f"  {i}. {inv}")
            elif not args.texto:
                print("falta el texto"); return 1
            elif args.accion == "tarea":
                ax.cambiar_tarea(args.texto); print("tarea actualizada y registrada")
            else:
                ax.agregar_invariante(args.texto); print("invariante agregado y registrado")
        elif args.cmd == "memoria":
            if args.accion == "verificar":
                ok, cant, msg = ax.memoria.verificar()
                print(("OK" if ok else "ROTA") + f" · {cant} entradas · {msg}")
                return 0 if ok else 2
            elif args.accion == "cabeza":
                print(ax.memoria.cabeza())
            elif args.accion == "agregar":
                if not args.texto:
                    print("falta el texto"); return 1
                ax.memoria.agregar("nota", "usuario", {"texto": args.texto}); print("registrado")
            else:
                for e in ax.memoria.entradas()[-args.n:]:
                    print(f"#{e['n']} {e['ts']} {e['tipo']} [{e['actor']}] {canon(e['datos'])[:110]}")
        elif args.cmd == "deriva":
            r = ax.medir_paso(args.texto)
            print(r["encabezado"])
            print("→ el código DESCARTA este paso y reancla la misión" if r["descartar"] else "→ paso aceptado")
        elif args.cmd == "proponer":
            n = ax.proponer(args.texto, reversible=not args.irreversible)
            print(f"propuesta #{n} registrada; espera tu decisión (axioma aprobar {n})")
        elif args.cmd == "pendientes":
            ps = ax.pendientes()
            if not ps:
                print("no hay propuestas pendientes")
            for p in ps:
                print(f"#{p['n']} {p['ts']} [{p['actor']}] {p['datos']['descripcion']} "
                      f"(reversible={p['datos']['reversible']})")
        elif args.cmd in ("aprobar", "rechazar"):
            ax.decidir(args.id, args.cmd == "aprobar")
            print(f"propuesta #{args.id}: {'aprobada' if args.cmd == 'aprobar' else 'rechazada'} y registrada")
    except MisionAlterada as e:
        print(f"ALERTA: {e}", file=sys.stderr)
        return 3
    except (ValueError, FileNotFoundError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
