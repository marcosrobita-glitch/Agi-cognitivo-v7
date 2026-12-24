#!/usr/bin/env python3
"""
aplicar_embed2.py — corrige el modo --embed: excluye el PRIMER token del promedio.

Motivo: en Qwen el primer token concentra activaciones enormes (atención "sumidero") que
dominan el promedio y tapan el significado de la frase. Con este parche el vector sale del
resto de los tokens.

  python3 aplicar_embed2.py axioma_qnss_core.cpp

Requiere haber aplicado antes aplicar_embed.py. Guarda copia en .bak2.
"""
import shutil
import sys

EDITS = [
    ("suma sin el primer token",
     "embSum_[i] += h[(off + (size_t)t) * d + i];",
     "if (off + (size_t)t > 0) embSum_[i] += h[(off + (size_t)t) * d + i];"),
    ("conteo sin el primer token",
     "embCount_ += (size_t)n;",
     "embCount_ += (size_t)n - (off == 0 ? 1 : 0);"),
]


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 1
    ruta = sys.argv[1]
    src = open(ruta, encoding="utf-8").read()
    if "embedText" not in src:
        print("primero aplica aplicar_embed.py")
        return 2
    if "off + (size_t)t > 0" in src:
        print("ya está aplicado: nada que hacer")
        return 0
    for nombre, ancla, _ in EDITS:
        n = src.count(ancla)
        if n != 1:
            print(f"ABORTO: '{nombre}' encontró {n} coincidencias (debe ser 1). No se modificó nada.")
            return 2
    for _, ancla, repl in EDITS:
        src = src.replace(ancla, repl, 1)
    shutil.copy2(ruta, ruta + ".bak2")
    open(ruta, "w", encoding="utf-8").write(src)
    print("listo: el vector ahora excluye el primer token (copia en " + ruta + ".bak2)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
