#!/usr/bin/env python3
"""
baker.py — Empaqueta un modelo en formato AXIOMA-QNSS con un manifiesto verificable.
Solo biblioteca estándar.

  python3 baker.py hornear   --dir ~/axioma_qwen --nombre qwen2.5-0.5b-instruct --licencia apache-2.0
  python3 baker.py dorada    --bin ~/downloads/axioma_qnss --dir ~/axioma_qwen
  python3 baker.py verificar --dir ~/axioma_qwen [--dorada --bin ~/downloads/axioma_qnss]
  python3 baker.py ver       --dir ~/axioma_qwen

El manifiesto (manifest.json) lleva: arquitectura, tokens de fin, el SHA-256 de cada fragmento, un
hash global del modelo y una prueba dorada (prompt fijo -> tokens esperados). Con él:
  - se detecta cualquier fragmento alterado o incompleto antes de usarlo;
  - se comprueba que el motor sigue dando el mismo resultado tras cualquier cambio;
  - un dispositivo remoto puede bajar los fragmentos (HTTP/IPFS) y verificarlos.

Límite honesto: los hashes prueban INTEGRIDAD (que no cambió nada). La AUTENTICIDAD (que lo publicó
quien dices) pide firma con clave pública; queda para la etapa de distribución.
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import time
from pathlib import Path

FORMATO = "axioma-qnss/1"
PROMPT_DORADO = "<|im_start|>user\nWhat is the capital of France?<|im_end|>\n<|im_start|>assistant\n"
FIJOS = ("axioma_config.txt", "vocab.bin", "embedding.bin", "output.bin", "output_norm.bin")


def sha_archivo(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for bloque in iter(lambda: f.read(1 << 20), b""):
            h.update(bloque)
    return h.hexdigest()


def leer_config(d: Path) -> dict:
    cfg = {}
    ruta = d / "axioma_config.txt"
    if not ruta.exists():
        raise SystemExit(f"falta {ruta}: ¿es una carpeta de modelo AXIOMA?")
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        if "=" in linea:
            k, v = linea.split("=", 1)
            cfg[k.strip()] = v.strip()
    return cfg


def rol(nombre: str) -> str:
    if re.fullmatch(r"blk\.\d+\.bin", nombre):
        return "capa"
    return {"embedding.bin": "embedding", "output.bin": "salida", "output_norm.bin": "norma_salida",
            "vocab.bin": "vocabulario", "axioma_config.txt": "configuracion"}.get(nombre, "otro")


def clave_orden(nombre: str):
    m = re.fullmatch(r"blk\.(\d+)\.bin", nombre)
    return (1, int(m.group(1))) if m else (0, nombre)


def listar_archivos(d: Path) -> list:
    n_capas = int(leer_config(d).get("n_layers", 0))
    esperados = list(FIJOS) + [f"blk.{i}.bin" for i in range(n_capas)]
    faltan = [n for n in esperados if not (d / n).exists()]
    if faltan:
        raise SystemExit(f"faltan archivos del modelo: {', '.join(faltan[:5])}")
    return sorted(esperados, key=clave_orden)


def modelo_hash(archivos: list) -> str:
    h = hashlib.sha256()
    for a in archivos:
        h.update(f"{a['nombre']}:{a['sha256']}\n".encode())
    return h.hexdigest()


def hornear(d: Path, nombre: str, licencia: str, fuente: str):
    cfg = leer_config(d)
    archivos = []
    print(f"calculando hashes de {len(listar_archivos(d))} archivos…", flush=True)
    for n in listar_archivos(d):
        p = d / n
        archivos.append({"nombre": n, "rol": rol(n), "bytes": p.stat().st_size, "sha256": sha_archivo(p)})
    capas = [a for a in archivos if a["rol"] == "capa"]
    salida = next(a for a in archivos if a["rol"] == "salida")
    tokens_fin = [int(cfg[k]) for k in ("eos", "eos2") if k in cfg]
    man = {
        "formato": FORMATO,
        "nombre": nombre,
        "licencia": licencia,
        "fuente": fuente,
        "creado": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "arquitectura": {k: cfg[k] for k in cfg if k not in ("model_name",)},
        "bos": int(cfg.get("bos", -1)),
        "tokens_fin": tokens_fin,
        "total_bytes": sum(a["bytes"] for a in archivos),
        "lectura_por_token_bytes": sum(a["bytes"] for a in capas) + salida["bytes"],
        "archivos": archivos,
        "modelo_hash": modelo_hash(archivos),
        "dorada": None,
        "adaptador_de": None,
    }
    (d / "manifest.json").write_text(json.dumps(man, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"manifest.json escrito · {len(archivos)} fragmentos · {man['total_bytes'] / 1e6:.0f} MB")
    print(f"modelo_hash: {man['modelo_hash']}")
    avisar_auditoria(f"modelo horneado: {nombre} hash {man['modelo_hash'][:16]}")
    return man


def cargar_manifest(d: Path) -> dict:
    ruta = d / "manifest.json"
    if not ruta.exists():
        raise SystemExit("no hay manifest.json: primero 'hornear'")
    return json.loads(ruta.read_text(encoding="utf-8"))


def correr_motor(binario: str, d: Path, n_tokens: int = 12) -> dict:
    r = subprocess.run([str(Path(binario).expanduser().resolve()), "--run", "--dir", str(d), "--prompt", PROMPT_DORADO,
                        "--tokens", str(n_tokens), "--topk", "1", "--temp", "0", "--threads", "4"],
                       capture_output=True, text=True, timeout=900)
    ids = None
    ram = None
    for linea in r.stdout.splitlines():
        if "ids:" in linea:
            ids = [int(x) for x in linea.split("ids:")[1].split()]
        m = re.search(r"ram=(\d+)MB", linea)
        if m:
            ram = int(m.group(1))
    if ids is None:
        raise SystemExit("el motor no devolvió tokens: " + (r.stderr or r.stdout)[:300])
    return {"ids": ids, "ram_pico_mb": ram}


def dorada(d: Path, binario: str):
    man = cargar_manifest(d)
    res = correr_motor(binario, d)
    man["dorada"] = {"prompt": PROMPT_DORADO, "tokens": 12, "ids": res["ids"], "ram_pico_mb": res["ram_pico_mb"]}
    (d / "manifest.json").write_text(json.dumps(man, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"prueba dorada guardada: {len(res['ids'])} tokens · pico de RAM {res['ram_pico_mb']} MB")
    print("tokens:", " ".join(map(str, res["ids"])))


def verificar(d: Path, con_dorada: bool, binario: str) -> int:
    man = cargar_manifest(d)
    malos = []
    for a in man["archivos"]:
        p = d / a["nombre"]
        if not p.exists():
            malos.append((a["nombre"], "falta"))
        elif p.stat().st_size != a["bytes"]:
            malos.append((a["nombre"], f"tamaño {p.stat().st_size} != {a['bytes']}"))
        elif sha_archivo(p) != a["sha256"]:
            malos.append((a["nombre"], "hash distinto: contenido alterado"))
    if malos:
        print(f"FALLA: {len(malos)} fragmento(s) con problemas")
        for n, m in malos[:10]:
            print(f"  - {n}: {m}")
        avisar_auditoria(f"verificación FALLÓ en {man['nombre']}: {len(malos)} fragmentos")
        return 2
    print(f"OK · {len(man['archivos'])} fragmentos íntegros · modelo_hash {man['modelo_hash'][:16]}…")
    if con_dorada:
        if not man.get("dorada"):
            print("el manifiesto no tiene prueba dorada: corre 'dorada' primero")
            return 3
        if not binario:
            print("falta --bin para la prueba dorada")
            return 3
        res = correr_motor(binario, d, man["dorada"]["tokens"])
        if res["ids"] == man["dorada"]["ids"]:
            print(f"OK · prueba dorada idéntica · pico de RAM {res['ram_pico_mb']} MB")
        else:
            print("FALLA: la prueba dorada cambió")
            print("  esperado:", " ".join(map(str, man["dorada"]["ids"])))
            print("  obtenido:", " ".join(map(str, res["ids"])))
            avisar_auditoria(f"prueba dorada FALLÓ en {man['nombre']}")
            return 4
    return 0


def ver(d: Path):
    man = cargar_manifest(d)
    a = man["arquitectura"]
    print(f"{man['nombre']} · {man['formato']} · licencia {man['licencia']}")
    print(f"capas={a.get('n_layers')} d={a.get('d_model')} vocab={a.get('vocab')} ctx={a.get('ctx')} "
          f"bos={man['bos']} fin={man['tokens_fin']}")
    print(f"{len(man['archivos'])} fragmentos · {man['total_bytes'] / 1e6:.0f} MB en disco · "
          f"{man['lectura_por_token_bytes'] / 1e6:.0f} MB leídos por token")
    print(f"modelo_hash {man['modelo_hash']}")
    dd = man.get("dorada")
    print("dorada: " + (f"{len(dd['ids'])} tokens, pico RAM {dd['ram_pico_mb']} MB" if dd else "sin definir"))


def avisar_auditoria(texto: str):
    """Si el comando 'axioma' está instalado, deja constancia en la memoria auditable."""
    try:
        subprocess.run(["axioma", "memoria", "agregar", texto], capture_output=True, timeout=30)
    except Exception:
        pass


def main() -> int:
    ap = argparse.ArgumentParser(description="Baker AXIOMA-QNSS")
    sp = ap.add_subparsers(dest="cmd")
    for nombre in ("hornear", "dorada", "verificar", "ver"):
        p = sp.add_parser(nombre)
        p.add_argument("--dir", required=True)
        if nombre == "hornear":
            p.add_argument("--nombre", required=True)
            p.add_argument("--licencia", default="desconocida")
            p.add_argument("--fuente", default="")
        if nombre in ("dorada", "verificar"):
            p.add_argument("--bin")
        if nombre == "verificar":
            p.add_argument("--dorada", action="store_true")
    args = ap.parse_args()
    if not args.cmd:
        ap.print_help()
        return 1
    d = Path(args.dir).expanduser()
    if args.cmd == "hornear":
        hornear(d, args.nombre, args.licencia, args.fuente)
    elif args.cmd == "dorada":
        if not args.bin:
            raise SystemExit("falta --bin")
        dorada(d, args.bin)
    elif args.cmd == "verificar":
        return verificar(d, args.dorada, args.bin)
    elif args.cmd == "ver":
        ver(d)
    return 0


if __name__ == "__main__":
    sys.exit(main())
