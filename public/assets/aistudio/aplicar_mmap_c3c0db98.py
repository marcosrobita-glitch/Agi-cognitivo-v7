#!/usr/bin/env python3
"""
aplicar_mmap.py — adelgaza la RAM del motor axioma_qnss (no cambia los resultados).

  python3 aplicar_mmap.py axioma_qnss_core.cpp

Cambios:
  1. Las capas se leen con mmap (en vez de copiarlas a un buffer) y, al terminar cada capa,
     se sueltan las páginas (madvise DONTNEED): la RAM del proceso no acumula pesos.
  2. El cabezal de salida (85 MB en Qwen 0.5B) se mapea y se procesa por trozos soltando páginas.
  3. La caché KV se reserva "perezosa": solo ocupa RAM la parte del contexto que se usa.
  4. 'ram=' ahora muestra el pico REAL del proceso (VmHWM), no una cifra teórica.

Cada cambio exige una coincidencia única; si alguna falla no se toca nada. Copia en .bak3.
"""
import shutil
import sys

SIMPLE = [
    ("include mman", "#include <sys/stat.h>", "#include <sys/mman.h>\n#include <sys/stat.h>"),
    ("campos del Slot", "int layer = -1; bool ready = false, busy = false;",
     "int layer = -1; bool ready = false, busy = false;\n    void *map = nullptr; size_t mapLen = 0;"),
    ("miembro headLen_", "Tensor head_, onorm_;", "Tensor head_, onorm_;\n    size_t headLen_ = 0;"),
    ("destructor", "free(head_.p);",
     "for (auto &sl : slot_) if (sl.map) munmap(sl.map, sl.mapLen);\n"
     "    if (head_.p) munmap(head_.p, headLen_);"),
    ("sin arena", "s.arena.resize(asz);", "(void)asz;"),
    ("cabezal mapeado", "head_.p = (uint8_t *)xal(want);",
     "{\n"
     "        int hfd = ::open((dir_ + \"/output.bin\").c_str(), O_RDONLY);\n"
     "        void *hm = (hfd >= 0) ? mmap(nullptr, want, PROT_READ, MAP_PRIVATE, hfd, 0) : MAP_FAILED;\n"
     "        if (hfd >= 0) ::close(hfd);\n"
     "        head_.p = (hm == MAP_FAILED) ? nullptr : (uint8_t *)hm;\n"
     "        headLen_ = want;\n"
     "    }"),
    ("sin lectura del cabezal",
     'if (!fss_.readWhole("output.bin", head_.p, want)) { fprintf(stderr, "lectura output\\n"); return false; }',
     "(void)0;"),
    ("soltar páginas del cabezal", "matvec(*pool_, *sc_, logits + v0, sub, nrm.data());",
     "matvec(*pool_, *sc_, logits + v0, sub, nrm.data());\n"
     "        dropPages(sub.p, (size_t)n * tensorBytes(1, d, QT_Q4));"),
    ("soltar páginas de la capa", "void Engine::release(Slot *s) {",
     "void Engine::release(Slot *s) {\n    if (s->map) dropPages(s->map, s->mapLen);"),
    ("KV perezosa (miembros)", "std::vector<float> k_, v_;", "LazyF32 k_, v_;"),
    ("RAM real", "a.ramMB = (sc_->bytes() + kv_->bytes() + slotArenaBytes() * 2 + tensorBytes(c_.vocab, d, QT_Q4)) >> 20;",
     "a.ramMB = rssPeakMB();"),
]

AYUDAS = '''// ---- ayudas de memoria (mmap) ----
static void dropPages(const void *p, size_t len) {
    const uintptr_t pg = (uintptr_t)sysconf(_SC_PAGESIZE);
    const uintptr_t a = ((uintptr_t)p + pg - 1) & ~(pg - 1);
    const uintptr_t b = ((uintptr_t)p + len) & ~(pg - 1);
    if (b > a) madvise((void *)a, b - a, MADV_DONTNEED);
}

static size_t rssPeakMB() {
    FILE *f = fopen("/proc/self/status", "r");
    if (!f) return 0;
    char line[256];
    size_t kb = 0;
    while (fgets(line, sizeof line, f))
        if (strncmp(line, "VmHWM:", 6) == 0) { kb = (size_t)atol(line + 6); break; }
    fclose(f);
    return kb >> 10;
}

// Buffer de floats reservado con mmap anónimo: las páginas se commitean al usarse.
struct LazyF32 {
    float *p_ = nullptr;
    size_t n_ = 0;
    LazyF32() = default;
    LazyF32(const LazyF32 &) = delete;
    LazyF32 &operator=(const LazyF32 &) = delete;
    ~LazyF32() { release(); }
    void release() { if (p_) munmap(p_, n_ * sizeof(float)); p_ = nullptr; n_ = 0; }
    void assign(size_t n, float) {
        release();
        void *m = mmap(nullptr, n * sizeof(float), PROT_READ | PROT_WRITE,
                       MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
        if (m != MAP_FAILED) { p_ = (float *)m; n_ = n; }
    }
    float *data() { return p_; }
    const float *data() const { return p_; }
    size_t size() const { return n_; }
};

'''

LOADSLOT = '''bool Engine::loadSlot(int layer, Slot *s) {
    const int d = c_.dModel, H = c_.nHeads, KVh = c_.nKvHeads, hd = c_.headDim, F = c_.dFF;
    struct Spec { int rows, cols, type; };
    const Spec spec[NW] = {
        {1, d, QT_F32}, {H * hd, d, QT_Q4}, {KVh * hd, d, QT_Q4}, {KVh * hd, d, QT_Q4},
        {d, H * hd, QT_Q4}, {1, d, QT_F32}, {F, d, QT_Q4}, {F, d, QT_Q4}, {d, F, QT_Q4},
        {1, H * hd, QT_F32}, {1, KVh * hd, QT_F32}, {1, KVh * hd, QT_F32}
    };
    size_t total = 0;
    for (int i = 0; i < NW; i++) total += tensorBytes(spec[i].rows, spec[i].cols, spec[i].type);
    const std::string name = "blk." + std::to_string(layer) + ".bin";
    if (fss_.sizeOf(name) != total) {
        fprintf(stderr, "%s: tamano inesperado\\n", name.c_str());
        return false;
    }
    if (s->map) { munmap(s->map, s->mapLen); s->map = nullptr; s->mapLen = 0; }
    const int fd = ::open((dir_ + "/" + name).c_str(), O_RDONLY);
    if (fd < 0) return false;
    void *m = mmap(nullptr, total, PROT_READ, MAP_PRIVATE, fd, 0);
    ::close(fd);
    if (m == MAP_FAILED) return false;
    madvise(m, total, MADV_WILLNEED);
    s->map = m;
    s->mapLen = total;
    uint8_t *base = (uint8_t *)m;
    size_t off = 0;
    for (int i = 0; i < NW; i++) {
        s->w[i].p = base + off;
        s->w[i].rows = spec[i].rows;
        s->w[i].cols = spec[i].cols;
        s->w[i].type = spec[i].type;
        off += tensorBytes(spec[i].rows, spec[i].cols, spec[i].type);
    }
    return true;
}

'''


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 1
    ruta = sys.argv[1]
    src = open(ruta, encoding="utf-8").read()
    if "LazyF32" in src:
        print("ya está aplicado: nada que hacer")
        return 0
    for nombre, ancla, _ in SIMPLE + [("class KV", "class KV {", ""),
                                      ("loadSlot inicio", "bool Engine::loadSlot(int layer, Slot *s) {", ""),
                                      ("acquire inicio", "bool Engine::acquire(int layer, Slot **out) {", "")]:
        n = src.count(ancla)
        if n != 1:
            print(f"ABORTO: '{nombre}' encontró {n} coincidencias (debe ser 1). No se modificó nada.")
            return 2
    # 1) reemplazo completo de loadSlot
    i0 = src.index("bool Engine::loadSlot(int layer, Slot *s) {")
    i1 = src.index("bool Engine::acquire(int layer, Slot **out) {")
    if i1 < i0:
        print("ABORTO: orden inesperado de funciones")
        return 2
    src = src[:i0] + LOADSLOT + src[i1:]
    # 2) ayudas antes de class KV
    src = src.replace("class KV {", AYUDAS + "class KV {", 1)
    # 3) cambios puntuales
    for _, ancla, repl in SIMPLE:
        src = src.replace(ancla, repl, 1)
    shutil.copy2(ruta, ruta + ".bak3")
    open(ruta, "w", encoding="utf-8").write(src)
    print(f"listo: motor adelgazado (copia en {ruta}.bak3)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
