#!/usr/bin/env python3
"""
aplicar_embed.py — agrega el modo --embed a axioma_qnss_core.cpp (sin reemplazar el archivo).

  python3 aplicar_embed.py axioma_qnss_core.cpp

Cada cambio busca un fragmento exacto que debe aparecer UNA sola vez. Si alguno no coincide,
no se toca nada. Se guarda una copia en .bak antes de escribir.

Nuevo uso del motor:
  ./axioma_qnss --embed "texto" --dir ~/axioma_qwen --embed-layer 16 --threads 4
imprime una línea:  EMBED v1 v2 ... v896   (promedio de los estados ocultos de esa capa)
"""
import shutil
import sys

EDITS = [
    # (nombre, ancla exacta, reemplazo)
    ("declaración pública",
     "    bool selfTestKernels();\n",
     "    bool selfTestKernels();\n"
     "    bool embedText(const std::string &text, int layer, std::vector<float> &out);\n"),

    ("miembros de estado",
     "    QuaternionMemoryRouter qrnn_;\n",
     "    QuaternionMemoryRouter qrnn_;\n"
     "    int embLayer_ = -1;\n"
     "    bool embStop_ = false;\n"
     "    std::vector<double> embSum_;\n"
     "    size_t embCount_ = 0;\n"),

    ("gancho en prefill",
     "if (!block(h.data() + off * d, n, l, pos0, true, aud)) return false;",
     "{\n"
     "                if (!block(h.data() + off * d, n, l, pos0, true, aud)) return false;\n"
     "                if (l == embLayer_) {\n"
     "                    for (int t = 0; t < n; t++)\n"
     "                        for (int i = 0; i < d; i++) embSum_[i] += h[(off + (size_t)t) * d + i];\n"
     "                    embCount_ += (size_t)n;\n"
     "                }\n"
     "                if (embStop_ && l >= embLayer_) break;\n"
     "            }"),

    ("implementación embedText",
     "int Engine::projectToVocab(const float *hidden, float *logits) {",
     "bool Engine::embedText(const std::string &text, int layer, std::vector<float> &out) {\n"
     "    const int d = c_.dModel;\n"
     "    if (layer < 0 || layer >= c_.nLayers) layer = (c_.nLayers * 2) / 3;\n"
     "    std::vector<int> ids = tok_.encode(text, c_.bos, c_.vocab);\n"
     "    embLayer_ = layer;\n"
     "    embStop_ = true;\n"
     "    embSum_.assign((size_t)d, 0.0);\n"
     "    embCount_ = 0;\n"
     "    std::vector<float> last((size_t)d);\n"
     "    const bool ok = prefill(ids, last.data(), nullptr);\n"
     "    embLayer_ = -1;\n"
     "    embStop_ = false;\n"
     "    if (!ok || embCount_ == 0) return false;\n"
     "    out.assign((size_t)d, 0.0f);\n"
     "    for (int i = 0; i < d; i++) out[i] = (float)(embSum_[i] / (double)embCount_);\n"
     "    return true;\n"
     "}\n\n"
     "int Engine::projectToVocab(const float *hidden, float *logits) {"),

    ("variables en main",
     "uint64_t seed = 42;",
     "uint64_t seed = 42;\n    std::string embedTxt;\n    int embedLayer = -1;"),

    ("argumentos --embed",
     'else if (a == "--run") mode = "run";',
     'else if (a == "--run") mode = "run";\n'
     '        else if (a == "--embed") { mode = "embed"; embedTxt = nxt(); }\n'
     '        else if (a == "--embed-layer") embedLayer = atoi(nxt().c_str());'),

    ("modo embed en main",
     'if (mode == "serve") return runHttpServer(e, servePort);',
     'if (mode == "embed") {\n'
     '        std::vector<float> v;\n'
     '        if (!e.embedText(embedTxt, embedLayer, v)) { fprintf(stderr, "embed fallo\\n"); return 1; }\n'
     '        printf("EMBED");\n'
     '        for (float x : v) printf(" %.6g", x);\n'
     '        printf("\\n");\n'
     '        return 0;\n'
     '    }\n'
     '    if (mode == "serve") return runHttpServer(e, servePort);'),
]


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 1
    ruta = sys.argv[1]
    src = open(ruta, encoding="utf-8").read()
    if "embedText" in src:
        print("ya tiene el modo --embed: nada que hacer")
        return 0
    for nombre, ancla, _ in EDITS:
        n = src.count(ancla)
        if n != 1:
            print(f"ABORTO: '{nombre}' encontró {n} coincidencias (debe ser 1). No se modificó nada.")
            return 2
    for _, ancla, repl in EDITS:
        src = src.replace(ancla, repl, 1)
    shutil.copy2(ruta, ruta + ".bak")
    open(ruta, "w", encoding="utf-8").write(src)
    print(f"listo: {len(EDITS)} cambios aplicados (copia en {ruta}.bak)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
