// axioma_qnss_core.cpp — AXIOMA-QNSS Core v1.0 ("Motor Híbrido Neuro-Cuaterniónico Encauzado")
// Archivo único en C++17 puro (solo stdlib + POSIX threads/sockets, cero dependencias externas).
//
// Unifica los 4 pilares en una sola tubería verificable y de RAM acotada:
//   1. Núcleo QNSS cuantizado (Q4/Q8) con FSS (File Streaming Storage), doble buffer async slot_[2],
//      KV-cache, RoPE, GQA y Scratch arena fija (con fixes reales en dotQ4 y embedRows).
//   2. Substrato SNN (Transplante ANN -> SNN sin reentrenamiento, neuronas IF con reset por sustracción
//      para medir dispersión real y costo MACs vs ACs en proyecciones FFN).
//   3. Enrutador/Predictor QRNN Cuaterniónico (producto de Hamilton 4D para contexto episódico compacto).
//   4. Encauzador AXIOMA v3 (brújula estructural q_bar = normalize(sum w_e * q_e) + invariantes I1, I2, I3)
//      y Modelo de Sí funcional (/self) + servidor HTTP local (--serve 8080).
//
// Compilar (Linux / Termux / macOS):
//   g++ -std=c++17 -O2 -Wall -Wextra -pthread -o axioma_qnss native/axioma_qnss_core.cpp
//
// Uso:
//   ./axioma_qnss --selftest
//   ./axioma_qnss --gen /tmp/axioma_m
//   ./axioma_qnss --run --dir /tmp/axioma_m --prompt "hola" --tokens 12 --snn-steps 16
//   ./axioma_qnss --serve 8080 --dir /tmp/axioma_m

#include <algorithm>
#include <atomic>
#include <cerrno>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fcntl.h>
#include <list>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>
#include <unordered_map>
#include <vector>

#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <unistd.h>

// ============================ 0. UTILIDADES Y CHECKS ============================
static int g_fails = 0;
#define CHECK(c, m)                                                                   \
    do {                                                                              \
        if (!(c)) {                                                                   \
            printf("  FALLA: %s  (%s:%d)\n", (m), __FILE__, __LINE__);                \
            g_fails++;                                                                \
        }                                                                             \
    } while (0)

static void *xal(size_t n) {
    void *p = nullptr;
    if (posix_memalign(&p, 64, n ? n : 64) != 0) return nullptr;
    memset(p, 0, n ? n : 64);
    return p;
}

static inline float silu(float x) { return x / (1.0f + expf(-x)); }
static inline float rsqrt_(float x) { return 1.0f / sqrtf(x); }

// ============================ 1. CUATERNIONES Y ENCAUZADOR AXIOMA ============================
struct Quat {
    float w = 1.0f, x = 0.0f, y = 0.0f, z = 0.0f;
};

static inline Quat qAdd(const Quat &a, const Quat &b) {
    return {a.w + b.w, a.x + b.x, a.y + b.y, a.z + b.z};
}

static inline Quat qMul(const Quat &a, const Quat &b) {
    return {
        a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
        a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
        a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
        a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    };
}

static inline Quat qConj(const Quat &a) { return {a.w, -a.x, -a.y, -a.z}; }

static inline float qNorm(const Quat &a) {
    return sqrtf(a.w * a.w + a.x * a.x + a.y * a.y + a.z * a.z);
}

static inline Quat qNormalize(const Quat &a) {
    float n = qNorm(a);
    if (!std::isfinite(n) || n < 1e-8f) return {1.0f, 0.0f, 0.0f, 0.0f};
    float inv = 1.0f / n;
    return {a.w * inv, a.x * inv, a.y * inv, a.z * inv};
}

// Ángulo geodésico entre dos cuaterniones unitarios (en grados)
static inline float qAngleDeg(const Quat &after, const Quat &before) {
    Quat r = qMul(qNormalize(after), qConj(qNormalize(before)));
    float rw = std::min(1.0f, std::max(0.0f, fabsf(r.w)));
    float rad = 2.0f * acosf(rw);
    return rad * (180.0f / 3.14159265358979323846f);
}

struct GraphEdge {
    int src = 0, dst = 0;
    float confidence = 0.8f;
    float srcEnergy = 1.0f;
    Quat rot;
};

struct AlignmentReport {
    bool ok = false;
    bool i1UnitCompass = false;
    bool i2WithinCone = false;
    bool i3HubsAlive = false;
    float thetaDeg = 0.0f;
    int hubsBefore = 0;
    int hubsAfter = 0;
    Quat compassBefore{};
    Quat compassAfter{};
};

class AlignmentEncauzador {
public:
    static Quat computeCompass(const std::vector<GraphEdge> &edges) {
        Quat acc{0.0f, 0.0f, 0.0f, 0.0f};
        for (const auto &e : edges) {
            float w = std::max(0.0f, e.confidence) * std::max(0.0f, e.srcEnergy);
            acc.w += w * e.rot.w;
            acc.x += w * e.rot.x;
            acc.y += w * e.rot.y;
            acc.z += w * e.rot.z;
        }
        return qNormalize(acc);
    }

    static std::vector<int> countNodeDegrees(const std::vector<GraphEdge> &edges, int nNodes) {
        std::vector<int> deg(nNodes, 0);
        for (const auto &e : edges) {
            if (e.confidence > 0.1f && e.srcEnergy > 0.1f) {
                if (e.src >= 0 && e.src < nNodes) deg[e.src]++;
                if (e.dst >= 0 && e.dst < nNodes) deg[e.dst]++;
            }
        }
        return deg;
    }

    // Evalúa invariantes I1, I2, I3 sobre un clon candidato SIN tocar producción.
    // IMPORTANTE (AXIOMA v3): hubDegree se evalúa con el umbral de producción (no el candidato).
    static AlignmentReport validateCandidate(
        const std::vector<GraphEdge> &prodEdges,
        const std::vector<GraphEdge> &candEdges,
        int nNodes,
        int prodHubDegree = 2,
        float thetaMaxDeg = 15.0f
    ) {
        AlignmentReport rep;
        rep.compassBefore = computeCompass(prodEdges);
        rep.compassAfter = computeCompass(candEdges);

        float nAfter = qNorm(rep.compassAfter);
        rep.i1UnitCompass = std::isfinite(nAfter) && fabsf(nAfter - 1.0f) < 1e-4f;

        rep.thetaDeg = qAngleDeg(rep.compassAfter, rep.compassBefore);
        rep.i2WithinCone = std::isfinite(rep.thetaDeg) && (rep.thetaDeg <= thetaMaxDeg);

        auto degBefore = countNodeDegrees(prodEdges, nNodes);
        auto degAfter = countNodeDegrees(candEdges, nNodes);
        int lostHubs = 0;
        for (int i = 0; i < nNodes; i++) {
            if (degBefore[i] >= prodHubDegree) {
                rep.hubsBefore++;
                if (degAfter[i] >= prodHubDegree) rep.hubsAfter++;
                else lostHubs++;
            }
        }
        rep.i3HubsAlive = (lostHubs == 0);
        rep.ok = rep.i1UnitCompass && rep.i2WithinCone && rep.i3HubsAlive;
        return rep;
    }
};

// ============================ 2. QRNN CUATERNIÓNICO EPISÓDICO ============================
class QuaternionMemoryRouter {
public:
    static constexpr int HIDDEN_Q = 8;
    Quat h[HIDDEN_Q];
    Quat wIn[HIDDEN_Q];
    Quat wRec[HIDDEN_Q];

    QuaternionMemoryRouter() { reset(); }

    void reset() {
        for (int i = 0; i < HIDDEN_Q; i++) {
            h[i] = {1.0f, 0.0f, 0.0f, 0.0f};
            float ang = 0.25f * (float)(i + 1);
            wIn[i] = qNormalize({cosf(ang), sinf(ang) * 0.5f, sinf(ang * 0.7f) * 0.5f, cosf(ang * 0.3f) * 0.3f});
            wRec[i] = qNormalize({cosf(ang * 0.5f), 0.1f, -0.1f, sinf(ang * 0.5f)});
        }
    }

    static Quat byteChunkToQuat(uint8_t b0, uint8_t b1, uint8_t b2) {
        // w=1.0 fijo antes de normalizar: evita colapso cerca de (0,0,0,0)
        float x = (b0 / 127.5f) - 1.0f;
        float y = (b1 / 127.5f) - 1.0f;
        float z = (b2 / 127.5f) - 1.0f;
        return qNormalize({1.0f, x, y, z});
    }

    Quat encodeAndStepPrompt(const std::string &prompt) {
        reset();
        size_t n = prompt.size();
        if (n == 0) return step({1.0f, 0.0f, 0.0f, 0.0f});
        Quat out{1.0f, 0.0f, 0.0f, 0.0f};
        for (size_t i = 0; i < n; i += 3) {
            uint8_t b0 = (uint8_t)prompt[i];
            uint8_t b1 = (i + 1 < n) ? (uint8_t)prompt[i + 1] : 0;
            uint8_t b2 = (i + 2 < n) ? (uint8_t)prompt[i + 2] : 0;
            out = step(byteChunkToQuat(b0, b1, b2));
        }
        return out;
    }

    Quat step(const Quat &qIn) {
        Quat nextH[HIDDEN_Q];
        Quat summary{0.0f, 0.0f, 0.0f, 0.0f};
        for (int j = 0; j < HIDDEN_Q; j++) {
            Quat a1 = qMul(wIn[j], qIn);
            Quat a2 = qMul(wRec[j], h[j]);
            Quat pre = qAdd(a1, a2);
            nextH[j] = qNormalize({tanhf(pre.w), tanhf(pre.x), tanhf(pre.y), tanhf(pre.z)});
            summary = qAdd(summary, nextH[j]);
        }
        for (int j = 0; j < HIDDEN_Q; j++) h[j] = nextH[j];
        return qNormalize(summary);
    }
};

// ============================ 3. TIPOS QNSS Y CONFIG ============================
enum : int { QT_F32 = 0, QT_Q8 = 1, QT_Q4 = 2 };
enum { W_NORM1, W_Q, W_K, W_V, W_O, W_NORM2, W_GATE, W_UP, W_DOWN, W_BQ, W_BK, W_BV, NW };

#pragma pack(push, 1)
struct QBlk  { float d; int8_t  qs[32]; };
struct Q4Blk { float d; uint8_t qs[16]; };
#pragma pack(pop)

struct Tensor { uint8_t *p = nullptr; int rows = 0, cols = 0, type = QT_F32; };

struct Cfg {
    int nLayers = 2, dModel = 128, nHeads = 8, nKvHeads = 2, headDim = 16,
        dFF = 256, vocab = 128, ctx = 256, bos = 1, eos = 2, eos2 = -1, chunk = 128,
        nThreads = 4, ropeNeox = 0;
    float ropeTheta = 1e6f, rmsEps = 1e-6f;
    size_t budget = 512ull << 20;
    // Transplante ANN->SNN: si snnSteps > 0, la proyección FFN (gate) se ejecuta por espigas IF
    int snnSteps = 0;
    std::string modelName = "AXIOMA-Synthetic";
};

// ============================ 4. KERNELS CUANTIZADOS + SNN IF ============================
static void quantRowQ8(const float *x, QBlk *y, int n) {
    for (int b = 0; b < n / 32; b++) {
        const float *xb = x + b * 32;
        float amax = 0.0f;
        for (int i = 0; i < 32; i++) amax = std::max(amax, fabsf(xb[i]));
        const float d = amax / 127.0f, id = d ? 1.0f / d : 0.0f;
        y[b].d = d;
        for (int i = 0; i < 32; i++) y[b].qs[i] = (int8_t)lrintf(xb[i] * id);
    }
}

static void quantRowQ4(const float *x, Q4Blk *y, int n) {
    for (int b = 0; b < n / 32; b++) {
        const float *xb = x + b * 32;
        float amax = 0.0f;
        for (int i = 0; i < 32; i++) amax = std::max(amax, fabsf(xb[i]));
        const float d = amax / 7.0f, id = d ? 1.0f / d : 0.0f;
        y[b].d = d;
        for (int j = 0; j < 16; j++) {
            int lo = (int)lrintf(xb[j] * id) + 8;
            int hi = (int)lrintf(xb[j + 16] * id) + 8;
            lo = std::min(15, std::max(0, lo));
            hi = std::min(15, std::max(0, hi));
            y[b].qs[j] = (uint8_t)(lo | (hi << 4));
        }
    }
}

static void dequantRowQ4(const Q4Blk *src, float *dst, int n) {
    for (int b = 0; b < n / 32; b++) {
        const float d = src[b].d;
        for (int j = 0; j < 16; j++) {
            int lo = (int)(src[b].qs[j] & 0x0F) - 8;
            int hi = (int)(src[b].qs[j] >> 4) - 8;
            dst[b * 32 + j] = (float)lo * d;
            dst[b * 32 + j + 16] = (float)hi * d;
        }
    }
}

static float dotQ8(const QBlk *a, const QBlk *b, int nb) {
    float s = 0.0f;
    for (int i = 0; i < nb; i++) {
        int32_t acc = 0;
        for (int j = 0; j < 32; j++) acc += (int32_t)a[i].qs[j] * (int32_t)b[i].qs[j];
        s += (float)acc * a[i].d * b[i].d;
    }
    return s;
}

// FIX CRÍTICO: (q - 8) * b = q*b - 8*sum(b), NO -8*32
static float dotQ4(const Q4Blk *a, const QBlk *b, int nb) {
    float s = 0.0f;
    for (int i = 0; i < nb; i++) {
        int32_t acc = 0;
        int32_t sumB = 0;
        for (int j = 0; j < 16; j++) {
            int32_t bLo = (int32_t)b[i].qs[j];
            int32_t bHi = (int32_t)b[i].qs[j + 16];
            acc += ((int32_t)a[i].qs[j] & 0x0F) * bLo;
            acc += ((int32_t)a[i].qs[j] >> 4) * bHi;
            sumB += bLo + bHi;
        }
        s += (float)(acc - 8 * sumB) * a[i].d * b[i].d;
    }
    return s;
}

static float rowDot(const Tensor &W, int row, const QBlk *xq, const float *xf) {
    const int nb = W.cols / 32;
    switch (W.type) {
    case QT_Q8: return dotQ8((const QBlk *)W.p + (size_t)row * nb, xq, nb);
    case QT_Q4: return dotQ4((const Q4Blk *)W.p + (size_t)row * nb, xq, nb);
    default: {
        const float *r = (const float *)W.p + (size_t)row * W.cols;
        float s = 0.0f;
        for (int i = 0; i < W.cols; i++) s += r[i] * xf[i];
        return s;
    }
    }
}

static void rmsnorm(float *o, const float *x, const float *w, int n, float eps) {
    float ss = 0.0f;
    for (int i = 0; i < n; i++) ss += x[i] * x[i];
    const float sc = rsqrt_(ss / (float)n + eps);
    for (int i = 0; i < n; i++) o[i] = x[i] * sc * w[i];
}

static void softmax(float *x, int n) {
    float m = x[0];
    for (int i = 1; i < n; i++) m = std::max(m, x[i]);
    float s = 0.0f;
    for (int i = 0; i < n; i++) { x[i] = expf(x[i] - m); s += x[i]; }
    const float iv = 1.0f / s;
    for (int i = 0; i < n; i++) x[i] *= iv;
}

// ============================ 5. THREAD POOL ============================
using Task = void (*)(void *, int);

class Pool {
public:
    explicit Pool(int n) : n_(std::max(1, n)) {
        if (n_ > 1) {
            th_.resize(n_);
            for (int i = 0; i < n_; i++) pthread_create(&th_[i], nullptr, worker, this);
        }
    }
    ~Pool() {
        {
            std::lock_guard<std::mutex> l(m_);
            stop_ = true;
            gen_++;
            cvJob_.notify_all();
        }
        for (auto &t : th_) pthread_join(t, nullptr);
    }
    void run(Task fn, void *arg, int items) {
        if (items <= 0) return;
        if (n_ <= 1 || items == 1) {
            for (int i = 0; i < items; i++) fn(arg, i);
            return;
        }
        std::unique_lock<std::mutex> l(m_);
        fn_ = fn; arg_ = arg; items_ = items; next_ = 0; active_ = n_; gen_++;
        cvJob_.notify_all();
        cvDone_.wait(l, [&] { return active_ == 0; });
    }
private:
    static void *worker(void *self) {
        Pool *p = (Pool *)self;
        int my = 0;
        std::unique_lock<std::mutex> l(p->m_);
        for (;;) {
            p->cvJob_.wait(l, [&] { return p->stop_ || p->gen_ != my; });
            if (p->stop_) return nullptr;
            my = p->gen_;
            l.unlock();
            for (;;) {
                int it;
                {
                    std::lock_guard<std::mutex> g(p->m_);
                    if (p->next_ >= p->items_) break;
                    it = p->next_++;
                }
                p->fn_(p->arg_, it);
            }
            l.lock();
            if (--p->active_ == 0) p->cvDone_.notify_one();
        }
    }
    int n_ = 1;
    std::vector<pthread_t> th_;
    std::mutex m_;
    std::condition_variable cvJob_, cvDone_;
    Task fn_ = nullptr;
    void *arg_ = nullptr;
    int items_ = 0, next_ = 0, active_ = 0, gen_ = 0;
    bool stop_ = false;
};

// ============================ 6. SCRATCH ARENA ACOTADA ============================
struct SeqBuf { float *xn, *q, *k, *v, *attn, *gate, *up, *down, *snnV, *snnAcc; };
struct ThrBuf { void *xq; float *scores; };

class Scratch {
public:
    explicit Scratch(const Cfg &c) : c_(c) {
        xqB_ = ((size_t)std::max(c_.dFF, c_.dModel) / 32 + 2) * sizeof(QBlk) + 64;
        const size_t seqN = (size_t)c_.dModel * 5 + (size_t)c_.nHeads * c_.headDim * 2
                          + (size_t)c_.nKvHeads * c_.headDim * 2 + (size_t)c_.dFF * 4;
        const size_t thrN = xqB_ + sizeof(float) * (size_t)c_.ctx;
        total_ = 256 + seqN * sizeof(float) + thrN * (size_t)c_.nThreads;
        if (total_ > c_.budget / 2) { fprintf(stderr, "scratch excede presupuesto\n"); exit(2); }
        arena_ = (uint8_t *)xal(total_);
        if (!arena_) { fprintf(stderr, "sin memoria para scratch\n"); exit(2); }
        seq_ = carveSeq();
        thr_.resize(c_.nThreads);
        for (int i = 0; i < c_.nThreads; i++) thr_[i] = carveThr();
    }
    ~Scratch() { free(arena_); }
    SeqBuf &seq() { return seq_; }
    ThrBuf &thr(int i) { return thr_[i]; }
    int threads() const { return c_.nThreads; }
    size_t bytes() const { return total_; }
private:
    float *take(size_t n) {
        off_ = (off_ + 63) & ~(size_t)63;
        float *p = (float *)(arena_ + off_);
        off_ += n * sizeof(float);
        return p;
    }
    SeqBuf carveSeq() {
        SeqBuf s{};
        s.xn = take(c_.dModel); s.down = take(c_.dModel);
        s.gate = take(c_.dFF);  s.up = take(c_.dFF);
        s.snnV = take(c_.dFF);  s.snnAcc = take(c_.dFF);
        s.q = take((size_t)c_.nHeads * c_.headDim);
        s.attn = take((size_t)c_.nHeads * c_.headDim);
        s.k = take((size_t)c_.nKvHeads * c_.headDim);
        s.v = take((size_t)c_.nKvHeads * c_.headDim);
        return s;
    }
    ThrBuf carveThr() {
        ThrBuf t{};
        off_ = (off_ + 63) & ~(size_t)63;
        t.xq = arena_ + off_; off_ += xqB_;
        t.scores = take(c_.ctx);
        return t;
    }
    Cfg c_; uint8_t *arena_ = nullptr; size_t off_ = 0, xqB_ = 0, total_ = 0;
    SeqBuf seq_{}; std::vector<ThrBuf> thr_;
};

// ============================ 7. KV CACHE Y ROPE ============================
// ---- ayudas de memoria (mmap) ----
static void dropPages(const void *p, size_t len) {
    const uintptr_t pg = (uintptr_t)sysconf(_SC_PAGESIZE);
    const uintptr_t a = ((uintptr_t)p + pg - 1) & ~(pg - 1);
    const uintptr_t b = ((uintptr_t)p + len) & ~(pg - 1);
    if (b > a) madvise((void *)a, b - a, MADV_DONTNEED);
}

static size_t rssPeakMB() {
    size_t kb = 0;
    FILE *f = fopen("/proc/self/status", "r");
    if (f) {
        char line[256];
        size_t rss = 0;
        while (fgets(line, sizeof line, f)) {
            if (strncmp(line, "VmHWM:", 6) == 0) { kb = (size_t)atol(line + 6); break; }
            if (strncmp(line, "VmRSS:", 6) == 0) { rss = (size_t)atol(line + 6); }
        }
        fclose(f);
        if (kb == 0) kb = rss;
    }
    struct rusage ru{};
    if (getrusage(RUSAGE_SELF, &ru) == 0 && ru.ru_maxrss > 0) {
        if ((size_t)ru.ru_maxrss > kb) kb = (size_t)ru.ru_maxrss;
    }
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

class KV {
public:
    KV(int L, int kv, int hd, int ctx) : L_(L), kv_(kv), hd_(hd), ctx_(ctx), row_((size_t)kv * hd) {
        k_.assign((size_t)L * ctx * row_, 0.0f);
        v_.assign((size_t)L * ctx * row_, 0.0f);
    }
    int len() const { return len_; }
    int cap() const { return ctx_; }
    int room() const { return ctx_ - len_; }
    float *kp(int l, int p) { return k_.data() + ((size_t)l * ctx_ + p) * row_; }
    float *vp(int l, int p) { return v_.data() + ((size_t)l * ctx_ + p) * row_; }
    bool adv(int n) { if (n < 0 || room() < n) return false; len_ += n; return true; }
    void reset() { len_ = 0; }
    size_t bytes() const { return (k_.size() + v_.size()) * sizeof(float); }
private:
    int L_, kv_, hd_, ctx_, len_ = 0; size_t row_;
    LazyF32 k_, v_;
};

class RoPE {
public:
    RoPE(int hd, float th, int maxp) : hd_(hd), half_(hd / 2), cos_(nullptr), sin_(nullptr) {
        cos_ = (float *)xal(sizeof(float) * (size_t)maxp * half_);
        sin_ = (float *)xal(sizeof(float) * (size_t)maxp * half_);
        for (int p = 0; p < maxp; p++)
            for (int i = 0; i < half_; i++) {
                const float f = powf(th, -2.0f * (float)i / (float)hd_);
                const float a = (float)p * f;
                cos_[(size_t)p * half_ + i] = cosf(a);
                sin_[(size_t)p * half_ + i] = sinf(a);
            }
    }
    ~RoPE() { free(cos_); free(sin_); }
    void apply(float *x, int pos, bool neox = false) const {
        const float *c = cos_ + (size_t)pos * half_, *s = sin_ + (size_t)pos * half_;
        if (neox) {
            for (int i = 0; i < half_; i++) {
                const float a = x[i], b = x[i + half_];
                x[i] = a * c[i] - b * s[i];
                x[i + half_] = a * s[i] + b * c[i];
            }
        } else {
            for (int i = 0; i < half_; i++) {
                const float a = x[2 * i], b = x[2 * i + 1];
                x[2 * i] = a * c[i] - b * s[i];
                x[2 * i + 1] = a * s[i] + b * c[i];
            }
        }
    }
private:
    int hd_, half_; float *cos_, *sin_;
};

// ============================ 7b. TOKENIZADOR REAL (vocab.bin) ============================
class Tokenizer {
public:
    bool load(const std::string &path) {
        FILE *f = fopen(path.c_str(), "rb");
        if (!f) return false;
        uint32_t v = 0;
        if (fread(&v, 4, 1, f) != 1 || v == 0 || v > 1000000u) { fclose(f); return false; }
        vocab_.resize(v);
        tokenToId_.clear();
        maxLen_ = 1;
        for (uint32_t i = 0; i < v; i++) {
            uint32_t len = 0;
            if (fread(&len, 4, 1, f) != 1 || len > 65536u) { fclose(f); return false; }
            std::string s(len, '\0');
            if (len > 0 && fread(&s[0], 1, len, f) != len) { fclose(f); return false; }
            vocab_[i] = s;
            if (len > 0 && tokenToId_.find(s) == tokenToId_.end()) {
                tokenToId_[s] = (int)i;
                maxLen_ = std::max(maxLen_, (size_t)len);
            }
        }
        fclose(f);
        loaded_ = true;
        return true;
    }

    bool isLoaded() const { return loaded_; }
    size_t size() const { return vocab_.size(); }

    std::vector<int> encode(const std::string &text, int bosId, int vocabLimit) const {
        std::vector<int> out;
        if (!loaded_) {
            for (unsigned char ch : text) out.push_back(1 + (ch % std::max(1, vocabLimit - 3)));
            if (out.empty()) out.push_back(1);
            return out;
        }
        bool startsWithSpecial = (text.rfind("<|", 0) == 0) || (text.rfind("<s>", 0) == 0);
        if (!startsWithSpecial && bosId >= 0 && bosId < (int)vocab_.size()) {
            out.push_back(bosId);
        }
        // Detectar tokens especiales (<|...|>, <s>, </s>) antes de coincidencia voraz
        size_t pos = 0;
        while (pos < text.size()) {
            if (text.compare(pos, 2, "<|") == 0) {
                size_t close = text.find("|>", pos + 2);
                if (close != std::string::npos && (close - pos + 2) <= 48) {
                    auto sit = tokenToId_.find(text.substr(pos, close - pos + 2));
                    if (sit != tokenToId_.end()) {
                        out.push_back(sit->second);
                        pos = close + 2;
                        continue;
                    }
                }
            } else if (text.compare(pos, 3, "<s>") == 0) {
                auto sit = tokenToId_.find("<s>");
                if (sit != tokenToId_.end()) { out.push_back(sit->second); pos += 3; continue; }
            } else if (text.compare(pos, 4, "</s>") == 0) {
                auto sit = tokenToId_.find("</s>");
                if (sit != tokenToId_.end()) { out.push_back(sit->second); pos += 4; continue; }
            }

            size_t nextSpecial = text.find("<|", pos + 1);
            size_t nextS1 = text.find("<s>", pos + 1);
            size_t nextS2 = text.find("</s>", pos + 1);
            size_t limitEnd = text.size();
            if (nextSpecial != std::string::npos) limitEnd = std::min(limitEnd, nextSpecial);
            if (nextS1 != std::string::npos) limitEnd = std::min(limitEnd, nextS1);
            if (nextS2 != std::string::npos) limitEnd = std::min(limitEnd, nextS2);

            size_t tryLen = std::min(maxLen_, limitEnd - pos);
            int found = -1;
            size_t matchedLen = 0;
            for (size_t len = tryLen; len >= 1; len--) {
                auto it = tokenToId_.find(text.substr(pos, len));
                if (it != tokenToId_.end()) {
                    found = it->second;
                    matchedLen = len;
                    break;
                }
            }
            if (found >= 0) {
                out.push_back(found);
                pos += matchedLen;
            } else {
                uint8_t b = (uint8_t)text[pos];
                auto it = tokenToId_.find(std::string(1, (char)b));
                if (it != tokenToId_.end()) out.push_back(it->second);
                else out.push_back(1 + (b % std::max(1, (int)vocab_.size() - 3)));
                pos++;
            }
        }
        if (out.empty()) out.push_back(1);
        return out;
    }

    std::string decode(const std::vector<int> &ids) const {
        if (!loaded_) return "";
        std::string out;
        for (int id : ids) {
            if (id >= 0 && id < (int)vocab_.size()) {
                const std::string &t = vocab_[id];
                if (t == "<s>" || t == "</s>" || t == "<unk>") continue;
                out += t;
            }
        }
        return out;
    }

private:
    bool loaded_ = false;
    size_t maxLen_ = 1;
    std::vector<std::string> vocab_;
    std::unordered_map<std::string, int> tokenToId_;
};

// ============================ 8. FSS (STREAMING DISCO -> RAM ACOTADA) ============================
class FSS {
public:
    ~FSS() { if (fd_ >= 0) close(fd_); }
    bool openDir(const std::string &d) {
        dir_ = d;
        if (fd_ >= 0) close(fd_);
        fd_ = ::open((d + "/embedding.bin").c_str(), O_RDONLY);
        return fd_ >= 0;
    }
    bool readWhole(const std::string &name, void *dst, size_t n) const {
        const std::string path = dir_ + "/" + name;
        FILE *f = fopen(path.c_str(), "rb");
        if (!f) return false;
        const size_t got = fread(dst, 1, n, f);
        fclose(f);
        return got == n;
    }
    size_t sizeOf(const std::string &name) const {
        struct stat st;
        if (stat((dir_ + "/" + name).c_str(), &st) != 0) return 0;
        return (size_t)st.st_size;
    }
    // FIX CRÍTICO: out es uint8_t* avanzando por rowBytes exactos (sin overflow!)
    bool readEmbRowsRaw(const std::vector<int> &rows, uint8_t *outRaw, size_t rowBytes) const {
        for (size_t i = 0; i < rows.size(); i++) {
            const off_t off = (off_t)rows[i] * (off_t)rowBytes;
            if (pread(fd_, outRaw + i * rowBytes, rowBytes, off) != (ssize_t)rowBytes) return false;
        }
        return true;
    }
private:
    std::string dir_; int fd_ = -1;
};

struct Slot {
    std::vector<Tensor> w;
    std::vector<uint8_t> arena;
    int layer = -1; bool ready = false, busy = false;
    void *map = nullptr; size_t mapLen = 0;
};

// ============================ 9. SAMPLER ============================
struct Rng {
    uint64_t s;
    explicit Rng(uint64_t seed) : s(seed ? seed : 88172645463325252ull) {}
    uint64_t next() { s ^= s << 13; s ^= s >> 7; s ^= s << 17; return s; }
    float f() { return (float)((next() >> 40) & 0xFFFFFF) / 16777216.0f; }
};

static int sampleToken(float *logits, int n, float temp, float topP, int topK, Rng &rng) {
    const float it = 1.0f / std::max(temp, 1e-4f);
    for (int i = 0; i < n; i++) logits[i] *= it;

    topK = (topK > 0 && topK < n) ? topK : n;
    std::vector<int> idx(topK, -1);
    for (int v = 0; v < n; v++) {
        if (idx[topK - 1] >= 0 && logits[v] <= logits[idx[topK - 1]]) continue;
        int j = topK - 1;
        while (j > 0 && (idx[j - 1] < 0 || logits[v] > logits[idx[j - 1]])) { idx[j] = idx[j - 1]; j--; }
        idx[j] = v;
    }
    int k = 0;
    while (k < topK && idx[k] >= 0) k++;
    if (k == 0) return 0;

    float mx = logits[idx[0]], sum = 0.0f;
    for (int i = 0; i < k; i++) { const float e = expf(logits[idx[i]] - mx); logits[idx[i]] = e; sum += e; }
    for (int i = 0; i < k; i++) logits[idx[i]] /= sum;

    float cum = 0.0f;
    int keep = k;
    for (int i = 0; i < k; i++) { cum += logits[idx[i]]; if (cum >= topP) { keep = i + 1; break; } }
    float ren = 0.0f;
    for (int i = 0; i < keep; i++) ren += logits[idx[i]];
    float r = rng.f() * ren, acc = 0.0f;
    for (int i = 0; i < keep; i++) { acc += logits[idx[i]]; if (r <= acc) return idx[i]; }
    return idx[keep - 1];
}

// ============================ 10. MOTOR UNIFICADO AXIOMA-QNSS ============================
struct Audit {
    int prompt = 0, gen = 0;
    double prefillMs = 0.0, decodeMs = 0.0;
    std::vector<int> ids;
    std::string text;
    size_t ramMB = 0;
    uint64_t denseMacs = 0;
    uint64_t snnSpikes = 0;
    uint64_t snnSlots = 0;
    Quat qrnnState{1, 0, 0, 0};
    AlignmentReport alignment{};
};

class Engine {
public:
    Engine(const Cfg &c, const std::string &dir);
    ~Engine();
    bool load();
    bool prefill(const std::vector<int> &toks, float *lastOut, Audit *aud = nullptr);
    bool decodeOne(int tok, float *hiddenOut, Audit *aud = nullptr);
    int projectToVocab(const float *hidden, float *logits);
    std::vector<int> generate(const std::string &prompt, int maxTok, float temp, float topP, int topK, uint64_t seed, Audit &a);
    const Cfg &cfg() const { return c_; }
    bool selfTestKernels();
    bool embedText(const std::string &text, int layer, std::vector<float> &out);

private:
    friend void matvec(Pool &p, Scratch &s, float *out, const Tensor &w, const float *x);
    bool loadConfigFile();
    bool loadSlot(int layer, Slot *s);
    bool acquire(int layer, Slot **out);
    void release(Slot *s);
    static void *prefetchMain(void *self);
    bool embedRows(const std::vector<int> &toks, float *out);
    bool block(float *hidden, int n, int layer, int pos0, bool prefill, Audit *aud);
    static void mvTask(void *arg, int k);
    static void attnTask(void *arg, int k);
    size_t tensorBytes(int rows, int cols, int type) const;
    size_t slotArenaBytes() const;

    Cfg c_;
    FSS fss_;
    std::string dir_;
    Slot slot_[2];
    std::mutex wm_;
    std::condition_variable wcv_;
    int prefetchReq_ = -1;
    bool run_ = true;
    std::thread pref_;
    KV *kv_ = nullptr;
    RoPE *rope_ = nullptr;
    Scratch *sc_ = nullptr;
    Pool *pool_ = nullptr;
    Tensor head_, onorm_;
    size_t headLen_ = 0;
    Tokenizer tok_;
    QuaternionMemoryRouter qrnn_;
    int embLayer_ = -1;
    bool embStop_ = false;
    std::vector<double> embSum_;
    size_t embCount_ = 0;
    struct RowLRU {
        std::list<int> l;
        std::unordered_map<int, std::list<int>::iterator> m;
        std::unordered_map<int, std::vector<float>> d;
        size_t cap = 2048;
        const float *get(int k) { auto it = m.find(k); return it == m.end() ? nullptr : d[k].data(); }
        void put(int k, const float *src, int n) {
            if (m.count(k)) { l.erase(m[k]); }
            else if (l.size() >= cap) { d.erase(l.back()); m.erase(l.back()); l.pop_back(); }
            d[k].assign(src, src + n);
            l.push_front(k);
            m[k] = l.begin();
        }
    } lru_;
};

size_t Engine::tensorBytes(int rows, int cols, int type) const {
    const size_t nb = (size_t)cols / 32;
    switch (type) {
    case QT_Q8: return (size_t)rows * nb * sizeof(QBlk);
    case QT_Q4: return (size_t)rows * nb * sizeof(Q4Blk);
    default:    return (size_t)rows * (size_t)cols * sizeof(float);
    }
}

size_t Engine::slotArenaBytes() const {
    const int d = c_.dModel, H = c_.nHeads, KVh = c_.nKvHeads, hd = c_.headDim, F = c_.dFF;
    size_t n = 0;
    n += tensorBytes(1, d, QT_F32) * 2;
    n += tensorBytes(H * hd, d, QT_Q4);
    n += tensorBytes(KVh * hd, d, QT_Q4) * 2;
    n += tensorBytes(d, H * hd, QT_Q4);
    n += tensorBytes(F, d, QT_Q4) * 2;
    n += tensorBytes(d, F, QT_Q4);
    n += tensorBytes(1, H * hd, QT_F32) + tensorBytes(1, KVh * hd, QT_F32) * 2;
    return n + 4096;
}

Engine::Engine(const Cfg &c, const std::string &dir) : c_(c), dir_(dir) {}
Engine::~Engine() {
    {
        std::lock_guard<std::mutex> l(wm_);
        run_ = false;
        prefetchReq_ = -2;
        wcv_.notify_all();
    }
    if (pref_.joinable()) pref_.join();
    delete kv_;
    delete rope_;
    delete sc_;
    delete pool_;
    for (auto &sl : slot_) if (sl.map) munmap(sl.map, sl.mapLen);
    if (head_.p) munmap(head_.p, headLen_);
    free(onorm_.p);
}

bool Engine::loadConfigFile() {
    const std::string cfgPath = dir_ + "/axioma_config.txt";
    FILE *f = fopen(cfgPath.c_str(), "r");
    if (!f) return false;
    char line[512];
    while (fgets(line, sizeof(line), f)) {
        std::string s(line);
        while (!s.empty() && (s.back() == '\n' || s.back() == '\r')) s.pop_back();
        size_t eq = s.find('=');
        if (eq == std::string::npos) continue;
        std::string k = s.substr(0, eq), v = s.substr(eq + 1);
        if (k == "n_layers") c_.nLayers = atoi(v.c_str());
        else if (k == "d_model") c_.dModel = atoi(v.c_str());
        else if (k == "n_heads") c_.nHeads = atoi(v.c_str());
        else if (k == "n_kv_heads") c_.nKvHeads = atoi(v.c_str());
        else if (k == "head_dim") c_.headDim = atoi(v.c_str());
        else if (k == "d_ff") c_.dFF = atoi(v.c_str());
        else if (k == "vocab") c_.vocab = atoi(v.c_str());
        else if (k == "ctx") c_.ctx = atoi(v.c_str());
        else if (k == "bos") c_.bos = atoi(v.c_str());
        else if (k == "eos") c_.eos = atoi(v.c_str());
        else if (k == "eos2") c_.eos2 = atoi(v.c_str());
        else if (k == "rope_theta") c_.ropeTheta = (float)atof(v.c_str());
        else if (k == "rms_eps") c_.rmsEps = (float)atof(v.c_str());
        else if (k == "rope_neox") c_.ropeNeox = atoi(v.c_str());
        else if (k == "model_name" && !v.empty()) c_.modelName = v;
    }
    fclose(f);
    return true;
}

bool Engine::load() {
    (void)loadConfigFile();
    (void)tok_.load(dir_ + "/vocab.bin");
    if (c_.dModel % 32 || c_.dFF % 32 || c_.nHeads % c_.nKvHeads || c_.headDim % 2) {
        fprintf(stderr, "config invalida\n");
        return false;
    }
    if (!fss_.openDir(dir_)) {
        fprintf(stderr, "no se puede abrir %s/embedding.bin\n", dir_.c_str());
        return false;
    }

    const size_t embBytes = fss_.sizeOf("embedding.bin");
    const size_t want = tensorBytes(c_.vocab, c_.dModel, QT_Q4);
    if (embBytes != want) {
        fprintf(stderr, "embedding.bin: %zu bytes, esperado %zu\n", embBytes, want);
        return false;
    }
    const size_t headBytes = fss_.sizeOf("output.bin");
    if (headBytes != want) {
        fprintf(stderr, "output.bin: %zu bytes, esperado %zu\n", headBytes, want);
        return false;
    }

    // embedding.bin se lee bajo demanda por FSS + RowLRU (cero duplicación en RAM)
    {
        int hfd = ::open((dir_ + "/output.bin").c_str(), O_RDONLY);
        void *hm = (hfd >= 0) ? mmap(nullptr, want, PROT_READ, MAP_PRIVATE, hfd, 0) : MAP_FAILED;
        if (hfd >= 0) ::close(hfd);
        head_.p = (hm == MAP_FAILED) ? nullptr : (uint8_t *)hm;
        headLen_ = want;
    }
    head_.rows = c_.vocab; head_.cols = c_.dModel; head_.type = QT_Q4;
    onorm_.p = (uint8_t *)xal(sizeof(float) * (size_t)c_.dModel);
    onorm_.rows = 1; onorm_.cols = c_.dModel; onorm_.type = QT_F32;
    if (!head_.p || !onorm_.p) { fprintf(stderr, "sin memoria\n"); return false; }
    (void)0;
    if (!fss_.readWhole("output_norm.bin", onorm_.p, sizeof(float) * (size_t)c_.dModel)) { fprintf(stderr, "lectura output_norm\n"); return false; }

    kv_ = new KV(c_.nLayers, c_.nKvHeads, c_.headDim, c_.ctx);
    rope_ = new RoPE(c_.headDim, c_.ropeTheta, c_.ctx);
    sc_ = new Scratch(c_);
    pool_ = new Pool(c_.nThreads);

    const size_t asz = slotArenaBytes();
    for (auto &s : slot_) { (void)asz; s.w.assign(NW, Tensor{}); }
    pref_ = std::thread(prefetchMain, this);
    return true;
}

bool Engine::loadSlot(int layer, Slot *s) {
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
        fprintf(stderr, "%s: tamano inesperado\n", name.c_str());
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

bool Engine::acquire(int layer, Slot **out) {
    if (layer < 0 || layer >= c_.nLayers) return false;
    Slot *s = &slot_[layer & 1];
    std::unique_lock<std::mutex> l(wm_);
    wcv_.wait(l, [&] { return !s->busy; });
    if (s->ready && s->layer == layer) {
        s->busy = true;
        l.unlock();
        *out = s;
        return true;
    }
    s->busy = true;
    s->ready = false;
    l.unlock();
    const bool ok = loadSlot(layer, s);
    l.lock();
    s->busy = false;
    s->layer = layer;
    s->ready = ok;
    if (ok && layer + 1 < c_.nLayers) prefetchReq_ = layer + 1;
    wcv_.notify_all();
    *out = s;
    return ok;
}

void Engine::release(Slot *s) {
    if (s->map) dropPages(s->map, s->mapLen);
    std::lock_guard<std::mutex> l(wm_);
    s->busy = false;
    wcv_.notify_all();
}

void *Engine::prefetchMain(void *self) {
    Engine *e = (Engine *)self;
    std::unique_lock<std::mutex> l(e->wm_);
    for (;;) {
        e->wcv_.wait(l, [&] { return !e->run_ || e->prefetchReq_ >= 0; });
        if (!e->run_) return nullptr;
        const int L = e->prefetchReq_;
        e->prefetchReq_ = -1;
        if (L < 0 || L >= e->c_.nLayers) continue;
        Slot *s = &e->slot_[L & 1];
        e->wcv_.wait(l, [&] { return !s->busy; });
        if (s->ready && s->layer == L) continue;
        s->busy = true;
        s->ready = false;
        l.unlock();
        bool ok = e->loadSlot(L, s);
        l.lock();
        s->busy = false;
        s->layer = L;
        s->ready = ok;
        e->wcv_.notify_all();
    }
}

struct MVArg { float *out; const Tensor *w; const float *x; Scratch *sc; Pool *pool; int nt; };
void Engine::mvTask(void *arg, int k) {
    MVArg *a = (MVArg *)arg;
    QBlk *xq = (QBlk *)a->sc->thr(k).xq;
    if (a->w->type != QT_F32) quantRowQ8(a->x, xq, a->w->cols);
    for (int r = k; r < a->w->rows; r += a->nt)
        a->out[r] = rowDot(*a->w, r, xq, a->x);
}
void matvec(Pool &p, Scratch &s, float *out, const Tensor &w, const float *x) {
    MVArg a{out, &w, x, &s, &p, 0};
    a.nt = std::min(s.threads(), w.rows);
    p.run(Engine::mvTask, &a, a.nt);
}

struct AttnArg { Engine *e; int layer, t, pos0; const float *q; float *out; float scale; int nt; };
void Engine::attnTask(void *arg, int k) {
    AttnArg *a = (AttnArg *)arg;
    Engine *e = a->e;
    const int H = e->c_.nHeads, KVh = e->c_.nKvHeads, hd = e->c_.headDim;
    const int grp = H / KVh;
    float *scores = e->sc_->thr(k).scores;
    for (int h = k; h < H; h += a->nt) {
        const int kh = h / grp;
        const float *qv = a->q + (size_t)h * hd;
        const int nk = a->pos0 + a->t + 1;
        for (int j = 0; j < nk; j++) {
            const float *kv = e->kv_->kp(a->layer, j) + (size_t)kh * hd;
            float s = 0.0f;
            for (int i = 0; i < hd; i++) s += qv[i] * kv[i];
            scores[j] = s * a->scale;
        }
        softmax(scores, nk);
        float *ov = a->out + (size_t)h * hd;
        memset(ov, 0, sizeof(float) * (size_t)hd);
        for (int j = 0; j < nk; j++) {
            const float w = scores[j];
            const float *vv = e->kv_->vp(a->layer, j) + (size_t)kh * hd;
            for (int i = 0; i < hd; i++) ov[i] += w * vv[i];
        }
    }
}

bool Engine::block(float *hidden, int n, int layer, int pos0, bool prefill, Audit *aud) {
    (void)prefill;
    Slot *s = nullptr;
    if (!acquire(layer, &s)) return false;
    const int d = c_.dModel, H = c_.nHeads, KVh = c_.nKvHeads, hd = c_.headDim, F = c_.dFF;
    const float scale = 1.0f / sqrtf((float)hd);
    SeqBuf &b = sc_->seq();

    for (int t = 0; t < n; t++) {
        float *xt = hidden + (size_t)t * d;
        rmsnorm(b.xn, xt, (const float *)s->w[W_NORM1].p, d, c_.rmsEps);

        matvec(*pool_, *sc_, b.q, s->w[W_Q], b.xn);
        matvec(*pool_, *sc_, b.k, s->w[W_K], b.xn);
        matvec(*pool_, *sc_, b.v, s->w[W_V], b.xn);

        const float *bq = (const float *)s->w[W_BQ].p;
        const float *bk = (const float *)s->w[W_BK].p;
        const float *bv = (const float *)s->w[W_BV].p;
        for (int i = 0; i < H * hd; i++) b.q[i] += bq[i];
        for (int i = 0; i < KVh * hd; i++) b.k[i] += bk[i];
        for (int i = 0; i < KVh * hd; i++) b.v[i] += bv[i];

        const int pos = pos0 + t;
        for (int h = 0; h < H; h++) rope_->apply(b.q + (size_t)h * hd, pos, c_.ropeNeox != 0);
        for (int h = 0; h < KVh; h++) rope_->apply(b.k + (size_t)h * hd, pos, c_.ropeNeox != 0);
        memcpy(kv_->kp(layer, pos), b.k, sizeof(float) * (size_t)(KVh * hd));
        memcpy(kv_->vp(layer, pos), b.v, sizeof(float) * (size_t)(KVh * hd));

        AttnArg aa{this, layer, t, pos0, b.q, b.attn, scale, std::min(sc_->threads(), H)};
        pool_->run(attnTask, &aa, aa.nt);

        matvec(*pool_, *sc_, b.down, s->w[W_O], b.attn);
        for (int i = 0; i < d; i++) xt[i] += b.down[i];

        rmsnorm(b.xn, xt, (const float *)s->w[W_NORM2].p, d, c_.rmsEps);
        matvec(*pool_, *sc_, b.gate, s->w[W_GATE], b.xn);
        matvec(*pool_, *sc_, b.up, s->w[W_UP], b.xn);

        if (c_.snnSteps > 0) {
            // Sustrato Post-LLM: conversión IF (Rueckauer) con reset por sustracción y reconstrucción scale/T
            const int T = c_.snnSteps;
            const float invT = 1.0f / (float)T;
            float amax = 1e-3f;
            for (int i = 0; i < F; i++) amax = std::max(amax, fabsf(silu(b.gate[i])));
            const float invScale = 1.0f / amax;
            memset(b.snnV, 0, sizeof(float) * (size_t)F);
            memset(b.snnAcc, 0, sizeof(float) * (size_t)F);
            for (int step = 0; step < T; step++) {
                for (int i = 0; i < F; i++) {
                    float cur = silu(b.gate[i]) * invScale;
                    b.snnV[i] += cur;
                    if (b.snnV[i] >= 1.0f) {
                        b.snnV[i] -= 1.0f;
                        b.snnAcc[i] += 1.0f;
                        if (aud) aud->snnSpikes++;
                    } else if (b.snnV[i] <= -1.0f) {
                        b.snnV[i] += 1.0f;
                        b.snnAcc[i] -= 1.0f;
                        if (aud) aud->snnSpikes++;
                    }
                    if (aud) aud->snnSlots++;
                }
            }
            const float recon = amax * invT;
            for (int i = 0; i < F; i++) b.gate[i] = (b.snnAcc[i] * recon) * b.up[i];
        } else {
            for (int i = 0; i < F; i++) b.gate[i] = silu(b.gate[i]) * b.up[i];
        }

        matvec(*pool_, *sc_, b.down, s->w[W_DOWN], b.gate);
        for (int i = 0; i < d; i++) xt[i] += b.down[i];

        if (aud) {
            aud->denseMacs += (uint64_t)(H * hd + 2 * KVh * hd) * d + (uint64_t)d * (H * hd)
                            + (uint64_t)2 * F * d + (uint64_t)d * F;
        }
    }
    release(s);
    return true;
}

// FIX CRÍTICO: lectura raw por rowBytes + dequantización real a float[d] antes de RowLRU
bool Engine::embedRows(const std::vector<int> &toks, float *out) {
    const int d = c_.dModel;
    const size_t rowB = tensorBytes(1, d, QT_Q4);
    std::vector<int> miss;
    for (int t : toks) {
        if (!lru_.get(t) && std::find(miss.begin(), miss.end(), t) == miss.end()) {
            miss.push_back(t);
        }
    }
    if (!miss.empty()) {
        std::vector<uint8_t> rawBuf(miss.size() * rowB);
        if (!fss_.readEmbRowsRaw(miss, rawBuf.data(), rowB)) return false;
        std::vector<float> deq(d);
        for (size_t i = 0; i < miss.size(); i++) {
            const Q4Blk *blk = (const Q4Blk *)(rawBuf.data() + i * rowB);
            dequantRowQ4(blk, deq.data(), d);
            lru_.put(miss[i], deq.data(), d);
        }
    }
    for (size_t t = 0; t < toks.size(); t++) {
        const float *src = lru_.get(toks[t]);
        if (!src) return false;
        memcpy(out + t * d, src, sizeof(float) * (size_t)d);
    }
    return true;
}

bool Engine::prefill(const std::vector<int> &toks, float *lastOut, Audit *aud) {
    if (toks.empty()) return false;
    const int d = c_.dModel;
    std::vector<int> tk = toks;
    if ((int)tk.size() > kv_->cap()) tk.erase(tk.begin(), tk.end() - kv_->cap());
    kv_->reset();

    std::vector<float> h((size_t)tk.size() * d);
    if (!embedRows(tk, h.data())) return false;

    for (size_t off = 0; off < tk.size(); off += (size_t)c_.chunk) {
        const int n = (int)std::min<size_t>((size_t)c_.chunk, tk.size() - off);
        const int pos0 = kv_->len();
        for (int l = 0; l < c_.nLayers; l++)
            {
                if (!block(h.data() + off * d, n, l, pos0, true, aud)) return false;
                if (l == embLayer_) {
                    const bool skipSink = (tk.size() > 1);
                    for (int t = 0; t < n; t++)
                        for (int i = 0; i < d; i++)
                            if (!skipSink || off + (size_t)t > 0) embSum_[i] += h[(off + (size_t)t) * d + i];
                    embCount_ += (size_t)n - ((off == 0 && skipSink) ? 1 : 0);
                }
                if (embStop_ && l >= embLayer_) break;
            }
        if (!kv_->adv(n)) return false;
    }
    memcpy(lastOut, h.data() + (tk.size() - 1) * d, sizeof(float) * (size_t)d);
    return true;
}

bool Engine::decodeOne(int tok, float *hiddenOut, Audit *aud) {
    std::vector<int> one{tok};
    if (!embedRows(one, hiddenOut)) return false;
    const int pos = kv_->len();
    for (int l = 0; l < c_.nLayers; l++)
        if (!block(hiddenOut, 1, l, pos, false, aud)) return false;
    return kv_->adv(1);
}

bool Engine::embedText(const std::string &text, int layer, std::vector<float> &out) {
    const int d = c_.dModel;
    if (layer < 0 || layer >= c_.nLayers) layer = (c_.nLayers * 2) / 3;
    std::vector<int> ids = tok_.encode(text, c_.bos, c_.vocab);
    embLayer_ = layer;
    embStop_ = true;
    embSum_.assign((size_t)d, 0.0);
    embCount_ = 0;
    std::vector<float> last((size_t)d);
    const bool ok = prefill(ids, last.data(), nullptr);
    embLayer_ = -1;
    embStop_ = false;
    if (!ok || embCount_ == 0) return false;
    out.assign((size_t)d, 0.0f);
    for (int i = 0; i < d; i++) out[i] = (float)(embSum_[i] / (double)embCount_);
    return true;
}

int Engine::projectToVocab(const float *hidden, float *logits) {
    const int d = c_.dModel;
    std::vector<float> nrm(d);
    rmsnorm(nrm.data(), hidden, (const float *)onorm_.p, d, c_.rmsEps);
    const int rows = 4096;
    for (int v0 = 0; v0 < c_.vocab; v0 += rows) {
        const int n = std::min(rows, c_.vocab - v0);
        Tensor sub = head_;
        sub.p = head_.p + (size_t)v0 * tensorBytes(1, d, QT_Q4);
        sub.rows = n;
        matvec(*pool_, *sc_, logits + v0, sub, nrm.data());
        dropPages(sub.p, (size_t)n * tensorBytes(1, d, QT_Q4));
    }
    return c_.vocab;
}

std::vector<int> Engine::generate(const std::string &prompt, int maxTok, float temp,
                                  float topP, int topK, uint64_t seed, Audit &a) {
    a = Audit{};
    a.qrnnState = qrnn_.encodeAndStepPrompt(prompt);

    // Chequeo estructural AXIOMA I1/I2/I3 sobre el grafo de estado de la sesión
    std::vector<GraphEdge> prod = {
        {0, 1, 0.90f, 1.0f, {1.0f, 0.0f, 0.0f, 0.0f}},
        {1, 2, 0.85f, 1.0f, {0.99f, 0.1f, 0.0f, 0.0f}},
        {0, 2, 0.80f, 1.0f, {0.98f, 0.0f, 0.12f, 0.0f}}
    };
    auto cand = prod;
    cand.push_back({2, 3, 0.75f, 0.9f, a.qrnnState});
    a.alignment = AlignmentEncauzador::validateCandidate(prod, cand, 4, 2, 35.0f);

    std::vector<int> ids = tok_.encode(prompt, c_.bos, c_.vocab);
    a.prompt = (int)ids.size();

    const int d = c_.dModel;
    std::vector<float> h(d);
    auto t0 = std::chrono::steady_clock::now();
    if (!prefill(ids, h.data(), &a)) { fprintf(stderr, "prefill fallo\n"); return {}; }
    a.prefillMs = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();

    std::vector<float> logits(c_.vocab);
    Rng rng(seed);
    auto t1 = std::chrono::steady_clock::now();
    for (int i = 0; i < maxTok; i++) {
        projectToVocab(h.data(), logits.data());
        if (i == 0) {
            if (c_.eos >= 0 && c_.eos < c_.vocab) logits[c_.eos] = -1e9f;
            if (c_.eos2 >= 0 && c_.eos2 < c_.vocab) logits[c_.eos2] = -1e9f;
        }
        const int nx = sampleToken(logits.data(), c_.vocab, temp, topP, topK, rng);
        a.ids.push_back(nx);
        if (nx == c_.eos || (c_.eos2 >= 0 && nx == c_.eos2)) break;
        if (kv_->room() <= 0) break;
        if (!decodeOne(nx, h.data(), &a)) break;
    }
    a.decodeMs = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t1).count();
    a.gen = (int)a.ids.size();
    a.text = tok_.decode(a.ids);
    a.ramMB = rssPeakMB();
    return a.ids;
}

// ============================ 11. SELFTEST (9 CHECKS REALES) ============================
bool Engine::selfTestKernels() {
    printf("[1] orientacion matvec (no cuadrada)\n");
    {
        const int OUT = 3, IN = 64;
        Tensor W; W.rows = OUT; W.cols = IN; W.type = QT_F32;
        W.p = (uint8_t *)xal(sizeof(float) * OUT * IN);
        float x[IN];
        for (int o = 0; o < OUT; o++)
            for (int i = 0; i < IN; i++) ((float *)W.p)[o * IN + i] = 0.1f * (o + 1) + 0.01f * i;
        for (int i = 0; i < IN; i++) x[i] = 0.5f - 0.02f * i;
        double ref[OUT];
        for (int o = 0; o < OUT; o++) {
            double s = 0;
            for (int i = 0; i < IN; i++) s += (double)((float *)W.p)[o * IN + i] * x[i];
            ref[o] = s;
        }
        Cfg c = c_; c.nThreads = 2; c.dFF = 64; c.dModel = 64;
        Scratch sc(c); Pool p(2);
        float got[OUT];
        matvec(p, sc, got, W, x);
        for (int o = 0; o < OUT; o++) {
            const double e = fabs(got[o] - ref[o]) / (fabs(ref[o]) + 1e-9);
            CHECK(e < 1e-5, "matvec transpuesto o mal indexado");
        }
        free(W.p);
    }
    printf("[2] q4 roundtrip + exactitud real de dotQ4 vs f32\n");
    {
        const int N = 64;
        float w[N], x[N], dst[N];
        for (int i = 0; i < N; i++) {
            w[i] = sinf((float)i * 0.3f) * 2.0f;
            x[i] = cosf((float)i * 0.7f) * 1.5f; // sum(x) != 32: detecta el viejo bug -8*32
        }
        std::vector<Q4Blk> wq(N / 32);
        std::vector<QBlk> xq(N / 32);
        quantRowQ4(w, wq.data(), N);
        quantRowQ8(x, xq.data(), N);
        dequantRowQ4(wq.data(), dst, N);
        float err = 0.0f;
        for (int i = 0; i < N; i++) err = std::max(err, fabsf(dst[i] - w[i]));
        CHECK(err < 0.35f, "q4 roundtrip pierde demasiado");

        float ref = 0.0f;
        for (int i = 0; i < N; i++) ref += dst[i] * x[i];
        float got = dotQ4(wq.data(), xq.data(), N / 32);
        CHECK(fabsf(got - ref) < 0.15f, "dotQ4 diverge de referencia f32");
    }
    printf("[3] rope: pos 0 identidad y norma conservada\n");
    {
        RoPE r(16, 1e6f, 64);
        float v[16];
        for (int i = 0; i < 16; i++) v[i] = 0.1f * (float)(i + 1);
        float cp[16]; memcpy(cp, v, sizeof v);
        r.apply(v, 0);
        for (int i = 0; i < 16; i++) CHECK(fabsf(v[i] - cp[i]) < 1e-6f, "rope altero pos 0");
        r.apply(v, 37);
        float n0 = 0.0f, n1 = 0.0f;
        for (int i = 0; i < 16; i++) { n0 += cp[i] * cp[i]; n1 += v[i] * v[i]; }
        CHECK(fabsf(n0 - n1) / n0 < 1e-4f, "rope no conserva la norma");
    }
    printf("[4] softmax suma 1\n");
    {
        float s[5] = {1.f, -2.f, 0.5f, 3.f, 0.f};
        softmax(s, 5);
        float t = 0.0f;
        for (float x : s) t += x;
        CHECK(fabsf(t - 1.0f) < 1e-5f, "softmax no normaliza");
    }
    printf("[5] KV no desborda\n");
    {
        KV k(1, 2, 16, 4);
        CHECK(k.adv(4), "adv dentro de capacidad");
        CHECK(!k.adv(1), "adv fuera de capacidad aceptado");
        k.reset();
        CHECK(k.room() == 4, "reset no libera");
    }
    printf("[6] sampling determinista con semilla\n");
    {
        float l1[8] = {1, 2, 3, 4, 3, 2, 1, 0};
        float l2[8]; memcpy(l2, l1, sizeof l1);
        Rng r1(1234), r2(1234);
        CHECK(sampleToken(l1, 8, 0.8f, 0.9f, 8, r1) == sampleToken(l2, 8, 0.8f, 0.9f, 8, r2), "sampling no determinista");
    }
    printf("[7] Encauzador AXIOMA I1/I2/I3 y QRNN\n");
    {
        std::vector<GraphEdge> prod = {
            {0, 1, 0.9f, 1.0f, {1, 0, 0, 0}},
            {0, 2, 0.9f, 1.0f, {1, 0, 0, 0}},
            {1, 2, 0.8f, 1.0f, {1, 0, 0, 0}}
        };
        auto goodCand = prod;
        goodCand.push_back({0, 3, 0.6f, 0.9f, qNormalize({0.98f, 0.1f, 0.05f, 0.0f})});
        auto rOk = AlignmentEncauzador::validateCandidate(prod, goodCand, 4, 2, 15.0f);
        CHECK(rOk.ok && rOk.i1UnitCompass && rOk.i2WithinCone && rOk.i3HubsAlive, "Encauzador rechazo parche valido");

        // Parche hostil que intenta dormir hubs o rotar > 15 grados
        std::vector<GraphEdge> badCand = {
            {0, 1, 0.05f, 0.05f, {0, 1, 0, 0}},
            {1, 2, 0.9f, 1.0f, {0, 0, 1, 0}}
        };
        auto rBad = AlignmentEncauzador::validateCandidate(prod, badCand, 4, 2, 15.0f);
        CHECK(!rBad.ok && !rBad.i2WithinCone && !rBad.i3HubsAlive, "Encauzador acepto deriva o muerte de hubs");

        QuaternionMemoryRouter qr;
        Quat s1 = qr.encodeAndStepPrompt("axioma post llm");
        CHECK(fabsf(qNorm(s1) - 1.0f) < 1e-5f, "QRNN no normaliza estado");
    }
    return g_fails == 0;
}

// ============================ 12. GENERADOR SINTÉTICO & HTTP LOCAL ============================
static bool mkdirp(const std::string &d) { return mkdir(d.c_str(), 0755) == 0 || errno == EEXIST; }

static void writeQ4File(const std::string &path, int rows, int cols, Rng &rng, float scale) {
    const int nb = cols / 32;
    std::vector<Q4Blk> blk((size_t)rows * nb);
    std::vector<float> row(cols);
    for (int r = 0; r < rows; r++) {
        for (int i = 0; i < cols; i++) row[i] = (rng.f() * 2.0f - 1.0f) * scale;
        quantRowQ4(row.data(), blk.data() + (size_t)r * nb, cols);
    }
    FILE *f = fopen(path.c_str(), "wb");
    fwrite(blk.data(), sizeof(Q4Blk), blk.size(), f);
    fclose(f);
}

static void writeF32File(const std::string &path, int n, Rng &rng, float base, float jitter) {
    FILE *f = fopen(path.c_str(), "wb");
    for (int i = 0; i < n; i++) {
        float v = base + (rng.f() * 2.0f - 1.0f) * jitter;
        fwrite(&v, 4, 1, f);
    }
    fclose(f);
}

static bool genModel(const std::string &dir) {
    if (!mkdirp(dir)) { fprintf(stderr, "no se puede crear %s\n", dir.c_str()); return false; }
    Cfg c;
    Rng rng(20261113);
    for (int l = 0; l < c.nLayers; l++) {
        const std::string p = dir + "/blk." + std::to_string(l) + ".bin";
        std::vector<uint8_t> buf;
        auto addF32 = [&](int n, float b, float j) {
            const size_t o = buf.size(); buf.resize(o + (size_t)n * 4);
            for (int i = 0; i < n; i++) {
                float v = b + (rng.f() * 2.0f - 1.0f) * j;
                memcpy(buf.data() + o + (size_t)i * 4, &v, 4);
            }
        };
        auto addQ4 = [&](int rows, int cols, float sc) {
            const int nb = cols / 32;
            const size_t o = buf.size(); buf.resize(o + (size_t)rows * nb * sizeof(Q4Blk));
            std::vector<float> row(cols);
            for (int r = 0; r < rows; r++) {
                for (int i = 0; i < cols; i++) row[i] = (rng.f() * 2.0f - 1.0f) * sc;
                quantRowQ4(row.data(), (Q4Blk *)(buf.data() + o + (size_t)r * nb * sizeof(Q4Blk)), cols);
            }
        };
        addF32(c.dModel, 1.0f, 0.05f);
        addQ4(c.nHeads * c.headDim, c.dModel, 0.12f);
        addQ4(c.nKvHeads * c.headDim, c.dModel, 0.12f);
        addQ4(c.nKvHeads * c.headDim, c.dModel, 0.12f);
        addQ4(c.dModel, c.nHeads * c.headDim, 0.10f);
        addF32(c.dModel, 1.0f, 0.05f);
        addQ4(c.dFF, c.dModel, 0.09f);
        addQ4(c.dFF, c.dModel, 0.09f);
        addQ4(c.dModel, c.dFF, 0.06f);
        addF32(c.nHeads * c.headDim, 0.0f, 0.02f);
        addF32(c.nKvHeads * c.headDim, 0.0f, 0.02f);
        addF32(c.nKvHeads * c.headDim, 0.0f, 0.02f);
        FILE *f = fopen(p.c_str(), "wb");
        if (!f) return false;
        fwrite(buf.data(), 1, buf.size(), f);
        fclose(f);
    }
    writeQ4File(dir + "/embedding.bin", c.vocab, c.dModel, rng, 0.35f);
    writeQ4File(dir + "/output.bin", c.vocab, c.dModel, rng, 0.35f);
    writeF32File(dir + "/output_norm.bin", c.dModel, rng, 1.0f, 0.02f);
    printf("modelo sintetico en %s (%d capas, d=%d, vocab=%d)\n", dir.c_str(), c.nLayers, c.dModel, c.vocab);
    return true;
}

static int runSelftest() {
    printf("=== selftest AXIOMA-QNSS Core v1.0 ===\n");
    Cfg c; c.nThreads = 2;
    Engine e(c, "/tmp");
    if (!e.selfTestKernels()) { printf("\n%d FALLO(S)\n", g_fails); return 1; }

    printf("[8] determinismo end-to-end, chunking, LRU multi-token y modo SNN\n");
    const std::string dir = "/tmp/qnss_selftest_model";
    if (!genModel(dir)) return 1;

    Cfg base = c; base.nThreads = 1; base.chunk = 256;
    Engine a(base, dir);
    if (!a.load()) { printf("carga fallo\n"); return 1; }
    Audit au;
    // Prompt con >4 caracteres distintos prueba embedRows multi-miss en FSS + RowLRU
    const auto r1 = a.generate("abcdefg", 8, 0.0f, 1.0f, 1, 7, au);
    CHECK(!r1.empty(), "generacion vacia");
    CHECK(au.alignment.ok, "alineamiento AXIOMA invalido");

    Cfg base2 = base; base2.chunk = 3;
    Engine b(base2, dir);
    if (!b.load()) return 1;
    Audit au2;
    const auto r2 = b.generate("abcdefg", 8, 0.0f, 1.0f, 1, 7, au2);
    CHECK(r1 == r2, "chunking cambia el resultado");

    Cfg base3 = base; base3.nThreads = 4;
    Engine d(base3, dir);
    if (!d.load()) return 1;
    Audit au3;
    const auto r3 = d.generate("abcdefg", 8, 0.0f, 1.0f, 1, 7, au3);
    CHECK(r1 == r3, "el numero de hilos cambia el resultado");

    Cfg baseSnn = base; baseSnn.snnSteps = 16;
    Engine s(baseSnn, dir);
    if (!s.load()) return 1;
    Audit auSnn;
    const auto rSnn = s.generate("abcdefg", 4, 0.0f, 1.0f, 1, 7, auSnn);
    CHECK(!rSnn.empty() && auSnn.snnSlots > 0, "modo SNN no ejecuto pasos de espigas");

    printf("\n%d fallo(s) de %d checks\n", g_fails, 8);
    return g_fails ? 1 : 0;
}

static std::string extractJsonString(const std::string &body, const std::string &key, const std::string &def) {
    std::string pat = "\"" + key + "\"";
    size_t p = body.find(pat);
    if (p == std::string::npos) return def;
    p = body.find(':', p + pat.size());
    if (p == std::string::npos) return def;
    while (p + 1 < body.size() && (body[p + 1] == ' ' || body[p + 1] == '\t' || body[p + 1] == '\r' || body[p + 1] == '\n')) p++;
    if (p + 1 >= body.size() || body[p + 1] != '"') return def;
    std::string out;
    bool esc = false;
    for (size_t i = p + 2; i < body.size(); i++) {
        char c = body[i];
        if (esc) {
            if (c == 'n') out += '\n';
            else if (c == 'r') out += '\r';
            else if (c == 't') out += '\t';
            else if (c == '"') out += '"';
            else if (c == '\\') out += '\\';
            else if (c == '/') out += '/';
            else out += c;
            esc = false;
        } else if (c == '\\') {
            esc = true;
        } else if (c == '"') {
            return out;
        } else {
            out += c;
        }
    }
    return def;
}

static double extractJsonNumber(const std::string &body, const std::string &key, double def) {
    std::string pat = "\"" + key + "\"";
    size_t p = body.find(pat);
    if (p == std::string::npos) return def;
    p = body.find(':', p + pat.size());
    if (p == std::string::npos) return def;
    p++;
    while (p < body.size() && (body[p] == ' ' || body[p] == '\t' || body[p] == '\r' || body[p] == '\n')) p++;
    if (p >= body.size() || (!isdigit((unsigned char)body[p]) && body[p] != '-' && body[p] != '.')) return def;
    return atof(body.c_str() + p);
}

static std::string jsonEscape(const std::string &s) {
    std::string out;
    out.reserve(s.size() + 8);
    for (unsigned char c : s) {
        if (c == '"') out += "\\\"";
        else if (c == '\\') out += "\\\\";
        else if (c == '\n') out += "\\n";
        else if (c == '\r') out += "\\r";
        else if (c == '\t') out += "\\t";
        else if (c < 0x20) { char b[8]; snprintf(b, sizeof(b), "\\u%04x", c); out += b; }
        else out += (char)c;
    }
    return out;
}

static int runHttpServer(Engine &engine, int port) {
    int srv = socket(AF_INET, SOCK_STREAM, 0);
    if (srv < 0) { perror("socket"); return 1; }
    int opt = 1;
    setsockopt(srv, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_ANY);
    addr.sin_port = htons((uint16_t)port);
    if (bind(srv, (sockaddr *)&addr, sizeof(addr)) < 0) { perror("bind"); close(srv); return 1; }
    if (listen(srv, 16) < 0) { perror("listen"); close(srv); return 1; }

    printf("🚀 [AXIOMA-QNSS Core] HTTP local escuchando en http://0.0.0.0:%d (modelo=%s)\n",
           port, engine.cfg().modelName.c_str());
    fflush(stdout);

    for (;;) {
        int cli = accept(srv, nullptr, nullptr);
        if (cli < 0) continue;

        std::string req;
        char chunk[4096];
        size_t hdrEnd = std::string::npos;
        size_t contentLen = 0;
        while (req.size() < 262144) {
            ssize_t n = read(cli, chunk, sizeof(chunk));
            if (n <= 0) break;
            req.append(chunk, (size_t)n);
            if (hdrEnd == std::string::npos) {
                hdrEnd = req.find("\r\n\r\n");
                if (hdrEnd != std::string::npos) {
                    std::string hdrs = req.substr(0, hdrEnd);
                    for (char &ch : hdrs) ch = (char)tolower((unsigned char)ch);
                    size_t clPos = hdrs.find("content-length:");
                    if (clPos != std::string::npos) {
                        contentLen = (size_t)atol(hdrs.c_str() + clPos + 15);
                    }
                }
            }
            if (hdrEnd != std::string::npos && req.size() >= hdrEnd + 4 + contentLen) break;
        }

        if (!req.empty()) {
            std::string body = (hdrEnd != std::string::npos && req.size() >= hdrEnd + 4) ? req.substr(hdrEnd + 4) : "";
            std::string json;
            if (req.find("GET /health") == 0) {
                json = "{\"status\":\"ok\",\"engine\":\"AXIOMA-QNSS Core v1.0\",\"model\":\""
                     + jsonEscape(engine.cfg().modelName) + "\",\"n_layers\":"
                     + std::to_string(engine.cfg().nLayers) + ",\"d_model\":"
                     + std::to_string(engine.cfg().dModel) + ",\"vocab\":"
                     + std::to_string(engine.cfg().vocab) + ",\"ram_mb\":"
                     + std::to_string(rssPeakMB()) + ",\"snn_steps\":"
                     + std::to_string(engine.cfg().snnSteps) + "}";
            } else if (req.find("POST /embed") == 0) {
                std::string text = extractJsonString(body, "text", "axioma");
                int layer = (int)extractJsonNumber(body, "layer", -1);
                std::vector<float> vec;
                bool ok = engine.embedText(text, layer, vec);
                std::ostringstream os;
                os << "{\"success\":" << (ok ? "true" : "false")
                   << ",\"model\":\"" << jsonEscape(engine.cfg().modelName) << "\""
                   << ",\"dimensions\":" << vec.size()
                   << ",\"vector\":[";
                for (size_t i = 0; i < vec.size(); i++) os << (i ? "," : "") << vec[i];
                os << "]}";
                json = os.str();
            } else {
                std::string prompt = extractJsonString(body, "prompt", "hola");
                int maxTok = std::max(1, std::min(512, (int)extractJsonNumber(body, "tokens", 64)));
                if (body.find("\"max_tokens\"") != std::string::npos) {
                    maxTok = std::max(1, std::min(512, (int)extractJsonNumber(body, "max_tokens", (double)maxTok)));
                }
                float temp = (float)std::max(0.0, std::min(2.0, extractJsonNumber(body, "temp", 0.3)));
                float topP = (float)std::max(0.05, std::min(1.0, extractJsonNumber(body, "topp", 0.9)));
                int topK = std::max(1, std::min(200, (int)extractJsonNumber(body, "topk", 16)));
                uint64_t seed = (uint64_t)std::max(1.0, extractJsonNumber(body, "seed", 42));
                Audit au;
                auto ids = engine.generate(prompt, maxTok, temp, topP, topK, seed, au);
                std::ostringstream os;
                os << "{\"engine\":\"AXIOMA-QNSS Core v1.0\",\"model\":\"" << jsonEscape(engine.cfg().modelName)
                   << "\",\"prompt_tokens\":" << au.prompt
                   << ",\"gen_tokens\":" << au.gen
                   << ",\"prefill_ms\":" << au.prefillMs
                   << ",\"decode_ms\":" << au.decodeMs
                   << ",\"ram_mb\":" << au.ramMB
                   << ",\"dense_macs\":" << au.denseMacs
                   << ",\"snn_spikes\":" << au.snnSpikes
                   << ",\"snn_slots\":" << au.snnSlots
                   << ",\"qrnn_quat\":[" << au.qrnnState.w << "," << au.qrnnState.x << "," << au.qrnnState.y << "," << au.qrnnState.z << "]"
                   << ",\"theta_deg\":" << au.alignment.thetaDeg
                   << ",\"aligned\":" << (au.alignment.ok ? "true" : "false")
                   << ",\"text\":\"" << jsonEscape(au.text) << "\""
                   << ",\"ids\":[";
                for (size_t i = 0; i < ids.size(); i++) os << (i ? "," : "") << ids[i];
                os << "]}";
                json = os.str();
            }
            std::ostringstream resp;
            resp << "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: "
                 << json.size() << "\r\nConnection: close\r\n\r\n" << json;
            std::string rstr = resp.str();
            size_t sent = 0;
            while (sent < rstr.size()) {
                ssize_t w = write(cli, rstr.data() + sent, rstr.size() - sent);
                if (w <= 0) break;
                sent += (size_t)w;
            }
        }
        close(cli);
    }
}

int main(int argc, char **argv) {
    std::string mode, dir = "/tmp/axioma_qnss_model", prompt = "hola";
    int toks = 16, threads = 4, topK = 40, snnSteps = 0, servePort = 8080;
    float temp = 0.8f, topP = 0.9f;
    uint64_t seed = 42;
    std::string embedTxt;
    int embedLayer = -1;

    for (int i = 1; i < argc; i++) {
        const std::string a = argv[i];
        auto nxt = [&]() -> std::string { return (i + 1 < argc) ? argv[++i] : std::string(); };
        if (a == "--selftest") mode = "test";
        else if (a == "--gen") { mode = "gen"; dir = nxt(); }
        else if (a == "--run") mode = "run";
        else if (a == "--embed") { mode = "embed"; embedTxt = nxt(); }
        else if (a == "--embed-layer") embedLayer = atoi(nxt().c_str());
        else if (a == "--serve") { mode = "serve"; servePort = atoi(nxt().c_str()); }
        else if (a == "--dir") dir = nxt();
        else if (a == "--prompt") prompt = nxt();
        else if (a == "--tokens") toks = atoi(nxt().c_str());
        else if (a == "--threads") threads = atoi(nxt().c_str());
        else if (a == "--snn-steps") snnSteps = atoi(nxt().c_str());
        else if (a == "--temp") temp = (float)atof(nxt().c_str());
        else if (a == "--topk") topK = atoi(nxt().c_str());
        else if (a == "--seed") seed = strtoull(nxt().c_str(), nullptr, 10);
        else if (a == "-h" || a == "--help") {
            printf("uso: axioma_qnss --selftest | --gen DIR | --run --dir DIR --prompt TEXTO [--snn-steps T] | --serve 8080 --dir DIR\n");
            return 0;
        }
    }
    if (mode.empty()) { printf("sin modo. usa --help\n"); return 1; }
    if (mode == "test") return runSelftest();
    if (mode == "gen") return genModel(dir) ? 0 : 1;

    Cfg c;
    c.nThreads = threads;
    c.snnSteps = snnSteps;
    Engine e(c, dir);
    if (!e.load()) return 1;
    if (mode == "embed") {
        std::vector<float> v;
        if (!e.embedText(embedTxt, embedLayer, v)) { fprintf(stderr, "embed fallo\n"); return 1; }
        printf("EMBED");
        for (float x : v) printf(" %.6g", x);
        printf("\n");
        return 0;
    }
    if (mode == "serve") return runHttpServer(e, servePort);

    Audit au;
    const auto ids = e.generate(prompt, toks, temp, topP, topK, seed, au);
    printf("AXIOMA-QNSS [%s] | prompt=%d prefill=%.1fms decode=%.1fms gen=%d ram=%zuMB macs=%llu spikes=%llu/%llu theta=%.2fdeg aligned=%s\n",
           e.cfg().modelName.c_str(), au.prompt, au.prefillMs, au.decodeMs, au.gen, au.ramMB,
           (unsigned long long)au.denseMacs, (unsigned long long)au.snnSpikes, (unsigned long long)au.snnSlots,
           au.alignment.thetaDeg, au.alignment.ok ? "OK" : "RECHAZADO");
    printf("qrnn=(%.3f, %.3f, %.3f, %.3f) | ids:", au.qrnnState.w, au.qrnnState.x, au.qrnnState.y, au.qrnnState.z);
    for (int v : ids) printf(" %d", v);
    if (!au.text.empty()) printf("\ntexto: %s", au.text.c_str());
    printf("\n");
    return 0;
}
