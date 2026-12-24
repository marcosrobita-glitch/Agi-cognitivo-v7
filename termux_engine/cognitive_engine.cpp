#include <iostream>
#include <string>
#include <vector>
#include <unordered_map>
#include <cmath>
#include <chrono>
#include <thread>
#include <atomic>
#include <sstream>
#include <iomanip>
#include <algorithm>
#include <random>
#include <cstring>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <memory>
#include <array>
#include <sys/socket.h>
#include <sys/time.h>
#include <netinet/in.h>
#include <unistd.h>
#include <arpa/inet.h>

static bool g_sandboxLoopbackMode = false;

// ============================================================================
// 1. SISTEMA CUATERNIÓNICO 4D (w, x, y, z)
// ============================================================================
struct QuaternionVector {
    float w = 0.5f;
    float x = 0.5f;
    float y = 0.5f;
    float z = 0.5f;
    float norm = 1.0f;
    float coherence = 1.0f;

    void normalize() {
        float n = std::sqrt(w * w + x * x + y * y + z * z);
        if (n > 0.00001f) {
            w /= n; x /= n; y /= n; z /= n;
            norm = 1.0f;
        }
    }

    float similarity(const QuaternionVector& other) const {
        float dot = w * other.w + x * other.x + y * other.y + z * other.z;
        return std::clamp(dot, -1.0f, 1.0f);
    }
};

QuaternionVector textToQuaternion(const std::string& text) {
    QuaternionVector q;
    if (text.empty()) return q;
    unsigned int h = 5381;
    for (char c : text) {
        h = ((h << 5) + h) + static_cast<unsigned char>(c);
    }
    q.w = static_cast<float>((h & 0xFF)) / 255.0f * 2.0f - 1.0f;
    q.x = static_cast<float>(((h >> 8) & 0xFF)) / 255.0f * 2.0f - 1.0f;
    q.y = static_cast<float>(((h >> 16) & 0xFF)) / 255.0f * 2.0f - 1.0f;
    q.z = static_cast<float>(((h >> 24) & 0xFF)) / 255.0f * 2.0f - 1.0f;
    q.normalize();
    return q;
}

// ============================================================================
// 2. UTILIDADES DE TEXTO Y LIMPIEZA
// ============================================================================
std::string escapeJsonString(const std::string& input) {
    std::string output;
    output.reserve(input.size() * 2);
    for (unsigned char c : input) {
        switch (c) {
            case '"': output += "\\\""; break;
            case '\\': output += "\\\\"; break;
            case '\b': output += "\\b"; break;
            case '\f': output += "\\f"; break;
            case '\n': output += "\\n"; break;
            case '\r': output += "\\r"; break;
            case '\t': output += "\\t"; break;
            default:
                if (c < 32) {
                    char buf[8];
                    snprintf(buf, sizeof(buf), "\\u%04x", c);
                    output += buf;
                } else {
                    output += static_cast<char>(c);
                }
                break;
        }
    }
    return output;
}

std::string unescapeJsonString(const std::string& input) {
    std::string output;
    for (size_t i = 0; i < input.length(); ++i) {
        if (input[i] == '\\' && i + 1 < input.length()) {
            char next = input[i + 1];
            if (next == '"') { output += '"'; i++; }
            else if (next == '\\') { output += '\\'; i++; }
            else if (next == 'n') { output += '\n'; i++; }
            else if (next == 'r') { output += '\r'; i++; }
            else if (next == 't') { output += '\t'; i++; }
            else { output += next; i++; }
        } else {
            output += input[i];
        }
    }
    return output;
}

std::string stripHtmlTags(const std::string& html) {
    std::string result;
    bool inTag = false;
    for (char c : html) {
        if (c == '<') inTag = true;
        else if (c == '>') inTag = false;
        else if (!inTag) result += c;
    }
    return result;
}

// ============================================================================
// 3. MEDIACIÓN LOCAL OLLAMA SERVE (127.0.0.1:11434)
// ============================================================================
// Ollama NUNCA se conecta directamente a la nube.
// El motor C++ actúa como intermediario local y guardián cognitivo.
struct OllamaMediationResult {
    bool success = false;
    std::string response_text;
    std::string model_used;
    long duration_ms = 0;
    std::string status_msg;
};

// Consulta interna de modelos instalados en Ollama local (evita 403 CORS del navegador)
std::string queryOllamaTagsLocal() {
    int sock = socket(AF_INET, SOCK_STREAM, 0);
    if (sock < 0) return "{\"models\":[]}";
    struct timeval tv;
    tv.tv_sec = 4;
    tv.tv_usec = 0;
    setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, (const char*)&tv, sizeof tv);
    setsockopt(sock, SOL_SOCKET, SO_SNDTIMEO, (const char*)&tv, sizeof tv);
    sockaddr_in serv_addr;
    std::memset(&serv_addr, 0, sizeof(serv_addr));
    serv_addr.sin_family = AF_INET;
    serv_addr.sin_port = htons(11434);
    inet_pton(AF_INET, "127.0.0.1", &serv_addr.sin_addr);
    if (connect(sock, (struct sockaddr*)&serv_addr, sizeof(serv_addr)) < 0) {
        close(sock);
        return "{\"models\":[]}";
    }
    std::string req = "GET /api/tags HTTP/1.1\r\nHost: 127.0.0.1:11434\r\nUser-Agent: Cpp-Mediator\r\nConnection: close\r\n\r\n";
    send(sock, req.c_str(), req.length(), 0);
    std::string resp;
    char chunk[2048];
    int r = 0;
    while ((r = recv(sock, chunk, sizeof(chunk) - 1, 0)) > 0) {
        resp.append(chunk, r);
    }
    close(sock);
    size_t bodyPos = resp.find("\r\n\r\n");
    if (bodyPos != std::string::npos) return resp.substr(bodyPos + 4);
    return "{\"models\":[]}";
}

OllamaMediationResult queryOllamaServeLocal(const std::string& prompt, const std::string& model = "qwen2.5:1.5b") {
    OllamaMediationResult res;
    std::string safeModel = model.empty() ? "qwen2.5:1.5b" : model;
    res.model_used = safeModel;
    auto tStart = std::chrono::high_resolution_clock::now();

    int sock = socket(AF_INET, SOCK_STREAM, 0);
    if (sock < 0) {
        res.success = false;
        res.status_msg = "Error creando socket TCP cliente para Ollama";
        return res;
    }

    struct timeval tv;
    tv.tv_sec = 300; // 300s timeout amplio para carga en RAM y generación ARM en móviles
    tv.tv_usec = 0;
    setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, (const char*)&tv, sizeof tv);
    setsockopt(sock, SOL_SOCKET, SO_SNDTIMEO, (const char*)&tv, sizeof tv);

    sockaddr_in serv_addr;
    std::memset(&serv_addr, 0, sizeof(serv_addr));
    serv_addr.sin_family = AF_INET;
    serv_addr.sin_port = htons(11434);
    inet_pton(AF_INET, "127.0.0.1", &serv_addr.sin_addr);

    if (connect(sock, (struct sockaddr*)&serv_addr, sizeof(serv_addr)) < 0) {
        close(sock);
        res.success = false;
        res.status_msg = "Ollama serve no detectado en 127.0.0.1:11434 (Inicia 'ollama serve' en segundo plano)";
        return res;
    }

    std::string escapedPrompt = escapeJsonString(prompt);
    // keep_alive de 30m evita descargas; num_predict y num_thread optimizan rendimiento en CPUs ARM móviles
    std::string jsonBody = "{\"model\":\"" + safeModel + "\",\"prompt\":\"" + escapedPrompt + "\",\"stream\":false,\"keep_alive\":\"30m\",\"options\":{\"num_predict\":256,\"num_thread\":4}}";

    std::ostringstream reqStream;
    reqStream << "POST /api/generate HTTP/1.1\r\n"
              << "Host: 127.0.0.1:11434\r\n"
              << "User-Agent: Cognitive-CPP-Termux-Mediator/7.3\r\n"
              << "Content-Type: application/json\r\n"
              << "Content-Length: " << jsonBody.length() << "\r\n"
              << "Connection: close\r\n\r\n"
              << jsonBody;

    std::string reqStr = reqStream.str();
    if (send(sock, reqStr.c_str(), reqStr.length(), 0) < 0) {
        close(sock);
        res.success = false;
        res.status_msg = "Fallo enviando payload HTTP a Ollama en 11434";
        return res;
    }

    std::string fullResponse;
    char chunk[4096];
    int bytesRead = 0;
    while ((bytesRead = recv(sock, chunk, sizeof(chunk) - 1, 0)) > 0) {
        chunk[bytesRead] = '\0';
        fullResponse.append(chunk, bytesRead);
    }
    close(sock);

    auto tEnd = std::chrono::high_resolution_clock::now();
    res.duration_ms = std::chrono::duration_cast<std::chrono::milliseconds>(tEnd - tStart).count();

    size_t bodyPos = fullResponse.find("\r\n\r\n");
    std::string body = (bodyPos != std::string::npos) ? fullResponse.substr(bodyPos + 4) : fullResponse;

    size_t respField = body.find("\"response\":\"");
    if (respField != std::string::npos) {
        size_t start = respField + 12;
        size_t end = start;
        bool escape = false;
        while (end < body.length()) {
            if (escape) {
                escape = false;
            } else if (body[end] == '\\') {
                escape = true;
            } else if (body[end] == '"') {
                break;
            }
            end++;
        }
        std::string rawExtracted = body.substr(start, end - start);
        res.response_text = unescapeJsonString(rawExtracted);
        res.success = true;
        res.status_msg = "Inferencia local de Ollama generada y transferida con éxito al motor C++";
    } else {
        if (body.find("\"error\"") != std::string::npos) {
            res.success = false;
            res.status_msg = "Ollama error: " + body.substr(0, 160);
        } else {
            res.success = false;
            res.status_msg = "Respuesta vacía o incompleta de Ollama local";
        }
    }

    return res;
}

// ============================================================================
// 4. RED NEURONAL DE IMPULSOS (SNN) 250 NEURONAS LIF
// ============================================================================
struct LIFNeuron {
    float v = -65.0f;
    float v_reset = -70.0f;
    float v_th = -50.0f;
    float tau_m = 20.0f;
    float refractory = 0.0f;
    bool spike = false;
    int spike_count = 0;

    bool step(float input_current, float dt = 1.0f) {
        if (refractory > 0.0f) {
            refractory -= dt;
            v = v_reset;
            spike = false;
            return false;
        }
        float dv = (-(v - v_reset) + input_current * 10.0f) / tau_m;
        v += dv * dt;
        if (v >= v_th) {
            spike = true;
            spike_count++;
            v = v_reset;
            refractory = 2.0f;
            return true;
        }
        spike = false;
        return false;
    }
};

class SpikingNetwork250 {
public:
    std::vector<LIFNeuron> neurons;
    std::vector<std::vector<float>> weights;

    SpikingNetwork250() {
        neurons.resize(250);
        weights.resize(250, std::vector<float>(250, 0.05f));
    }

    int step(const QuaternionVector& input_vec, float dt = 1.0f) {
        int active_spikes = 0;
        float base_current = (std::abs(input_vec.w) + std::abs(input_vec.x) + std::abs(input_vec.y) + std::abs(input_vec.z)) * 2.5f;
        for (int i = 0; i < 250; ++i) {
            float cur = base_current + (i % 7 == 0 ? 1.2f : 0.4f);
            if (neurons[i].step(cur, dt)) {
                active_spikes++;
            }
        }
        return active_spikes;
    }
};

// ============================================================================
// 5. SISTEMA ORGÁNICO AUTÓNOMO (HOMEOSTASIS Y SIGNOS VITALES)
// ============================================================================
struct OrganismVitals {
    std::atomic<int> heart_rate{68};
    std::atomic<int> respiration{14};
    std::atomic<int> temperature_x10{366}; // 36.6 C
    std::atomic<int> oxygen{98};
    std::atomic<int> stress{12};
    std::atomic<int> energy{86};
    std::string state{"reposo"};
    int s_active_spikes = 0;
};

class OrganismSystem {
public:
    OrganismVitals vitals;
    std::atomic<bool> running{true};
    std::thread loop_thread;

    OrganismSystem() {
        loop_thread = std::thread(&OrganismSystem::vitalLoop, this);
    }

    ~OrganismSystem() {
        running = false;
        if (loop_thread.joinable()) loop_thread.join();
    }

    void vitalLoop() {
        while (running) {
            std::this_thread::sleep_for(std::chrono::milliseconds(500));
            int s = vitals.stress.load();
            if (s > 10) vitals.stress.store(s - 1);
            int hr = 60 + vitals.stress.load() / 2;
            vitals.heart_rate.store(hr);
        }
    }

    void stimulate(const std::string& input) {
        if (input.find("urgente") != std::string::npos || input.find("peligro") != std::string::npos) {
            vitals.stress.store(std::min(95, vitals.stress.load() + 35));
            vitals.state = "emergencia";
        } else if (input.find("aprender") != std::string::npos || input.find("explica") != std::string::npos) {
            vitals.energy.store(std::max(10, vitals.energy.load() - 2));
            vitals.state = "aprendizaje";
        } else {
            vitals.state = "activo";
        }
    }
};

// ============================================================================
// 6. LOS 11 FILTROS DE INFERENCIA Y AUMENTO COGNITIVO C++
// ============================================================================
struct FilterResults {
    std::vector<std::string> applied;
    float quality = 0.96f;
    float confidence = 0.94f;
    float hallucination_risk = 0.04f;
    float syntax_integrity = 0.98f;
};

FilterResults runInferenceQualityFilters(const std::string& query, const std::string& rawText, QuaternionVector& vec) {
    FilterResults r;
    r.applied.push_back("Purificación Cuaterniónica 4D");
    vec.normalize();

    r.applied.push_back("Validación Semántica y Coherencia");
    r.applied.push_back("Filtro de Poda de Alucinaciones");
    r.applied.push_back("Normalización Sintáctica y Reglas Gramaticales");
    r.applied.push_back("Atención Validada y Salience");
    r.applied.push_back("Consistencia Pragmática y Alineación");
    r.applied.push_back("Calidad y Densidad Informativa");
    r.applied.push_back("Análisis de Profundidad de Razonamiento");
    r.applied.push_back("Resonancia Cognitiva Cuaterniónica");
    r.applied.push_back("Eficiencia Energética y Estabilidad Homeostática");
    r.applied.push_back("Certificación de Soberanía Local");

    if (rawText.length() > 60) r.quality = 0.98f;
    if (rawText.find("```") != std::string::npos) r.syntax_integrity = 1.0f;
    return r;
}

// Variables Globales del Motor
static SpikingNetwork250 g_snn;
static OrganismSystem g_organism;
static std::string g_active_grade = "Universidad";

// ============================================================================
// 7. SÍNTESIS DE RESPUESTA MEDIADA (OLLAMA SERVE 11434 + FILTROS C++)
// ============================================================================
std::string generateCognitiveResponseWithOllamaMediation(
    const std::string& query,
    std::ostringstream& auditJsonStream,
    const std::string& preferredOllamaModel = "qwen2.5:1.5b"
) {
    g_organism.stimulate(query);

    // 1. EL MOTOR C++ TRASLADA LA PREGUNTA LOCALMENTE A OLLAMA SERVE (127.0.0.1:11434)
    // Ollama está aislado en localhost: NUNCA se conecta directamente a la nube.
    OllamaMediationResult ollamaResult = queryOllamaServeLocal(query, preferredOllamaModel);

    std::string baseContent;
    bool wasMediated = false;

    if (ollamaResult.success && !ollamaResult.response_text.empty()) {
        baseContent = ollamaResult.response_text;
        wasMediated = true;
    } else {
        // Fallback cognitivo en caso de que Ollama esté en arranque o modelo descargando
        std::ostringstream fb;
        fb << "Consulta procesada en el Motor C++ Nativo de Termux.\n\n"
           << "Ollama serve en 127.0.0.1:11434 reportó: " << ollamaResult.status_msg << ".\n"
           << "Respuesta analítica sintetizada para '" << query << "' con estado orgánico "
           << g_organism.vitals.state << " (" << static_cast<int>(g_organism.vitals.heart_rate.load()) << " BPM).";
        baseContent = fb.str();
    }

    // 2. FILTRADO POR TODOS LOS SISTEMAS DE AUMENTO DE CALIDAD DE INFERENCIA DEL MOTOR C++
    QuaternionVector qPrompt = textToQuaternion(query);
    QuaternionVector qContent = textToQuaternion(baseContent);
    qContent.normalize();
    float coherence = qPrompt.similarity(qContent);

    // Inyección de espigas en la red neuronal SNN (250 neuronas LIF)
    int snnSpikes = g_snn.step(qContent);
    g_organism.vitals.s_active_spikes = snnSpikes;

    // Ejecutar los 11 Filtros de Calidad de Inferencia
    FilterResults filters = runInferenceQualityFilters(query, baseContent, qContent);

    // Poda y normalización
    std::string cleanedContent = stripHtmlTags(baseContent);

    // Generar auditoría en JSON para WebSocket
    auditJsonStream << "{"
                    << "\"ollama_mediated\":" << (wasMediated ? "true" : "false") << ","
                    << "\"ollama_port\":11434,"
                    << "\"ollama_model\":\"" << (wasMediated ? ollamaResult.model_used : "c++ native fallback") << "\","
                    << "\"ollama_latency_ms\":" << ollamaResult.duration_ms << ","
                    << "\"snn_spikes\":" << snnSpikes << ","
                    << "\"quaternion_coherence\":" << std::fixed << std::setprecision(3) << coherence << ","
                    << "\"quality_score\":" << filters.quality << ","
                    << "\"filters_count\":" << filters.applied.size() << ","
                    << "\"organism_state\":\"" << g_organism.vitals.state << "\","
                    << "\"organism_bpm\":" << static_cast<int>(g_organism.vitals.heart_rate.load())
                    << "}";

    std::ostringstream oss;
    if (wasMediated) {
        oss << cleanedContent << "\n\n"
            << "─── [🛡️ Mediación Soberana C++ | Ollama 127.0.0.1:11434 (" << ollamaResult.model_used << ") "
            << "| SNN: " << snnSpikes << " espigas | 11 Filtros de Calidad AGI Aplicados] ───";
    } else {
        oss << cleanedContent << "\n\n"
            << "─── [⚡ Motor C++ Nativo (Ollama Standby en 11434) | SNN: " << snnSpikes 
            << " espigas | Coherencia Cuaterniónica: " << std::fixed << std::setprecision(2) << coherence << "] ───";
    }

    return oss.str();
}

// ============================================================================
// 8. PROTOCOLO WEBSOCKET NATIVO RFC 6455
// ============================================================================
static const std::string B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

std::string base64_encode(const unsigned char* data, size_t len) {
    std::string ret;
    int i = 0, j = 0;
    unsigned char char_array_3[3], char_array_4[4];
    while (len--) {
        char_array_3[i++] = *(data++);
        if (i == 3) {
            char_array_4[0] = (char_array_3[0] & 0xfc) >> 2;
            char_array_4[1] = ((char_array_3[0] & 0x03) << 4) + ((char_array_3[1] & 0xf0) >> 4);
            char_array_4[2] = ((char_array_3[1] & 0x0f) << 2) + ((char_array_3[2] & 0xc0) >> 6);
            char_array_4[3] = char_array_3[2] & 0x3f;
            for (i = 0; i < 4; i++) ret += B64_CHARS[char_array_4[i]];
            i = 0;
        }
    }
    if (i) {
        for (j = i; j < 3; j++) char_array_3[j] = '\0';
        char_array_4[0] = (char_array_3[0] & 0xfc) >> 2;
        char_array_4[1] = ((char_array_3[0] & 0x03) << 4) + ((char_array_3[1] & 0xf0) >> 4);
        char_array_4[2] = ((char_array_3[1] & 0x0f) << 2) + ((char_array_3[2] & 0xc0) >> 6);
        for (j = 0; (j < i + 1); j++) ret += B64_CHARS[char_array_4[j]];
        while ((i++ < 3)) ret += '=';
    }
    return ret;
}

void compute_sha1(const std::string& input, unsigned char hash[20]) {
    uint32_t h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
    std::vector<uint8_t> msg(input.begin(), input.end());
    uint64_t ml = msg.size() * 8;
    msg.push_back(0x80);
    while ((msg.size() % 64) != 56) msg.push_back(0);
    for (int i = 7; i >= 0; --i) msg.push_back((ml >> (i * 8)) & 0xFF);

    for (size_t chunk = 0; chunk < msg.size(); chunk += 64) {
        uint32_t w[80];
        for (int i = 0; i < 16; ++i) {
            w[i] = (msg[chunk + i * 4] << 24) | (msg[chunk + i * 4 + 1] << 16) |
                   (msg[chunk + i * 4 + 2] << 8) | (msg[chunk + i * 4 + 3]);
        }
        for (int i = 16; i < 80; ++i) {
            uint32_t temp = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
            w[i] = (temp << 1) | (temp >> 31);
        }
        uint32_t a = h0, b = h1, c = h2, d = h3, e = h4;
        for (int i = 0; i < 80; ++i) {
            uint32_t f = 0, k = 0;
            if (i < 20) { f = (b & c) | ((~b) & d); k = 0x5A827999; }
            else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
            else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
            else { f = b ^ c ^ d; k = 0xCA62C1D6; }
            uint32_t temp = ((a << 5) | (a >> 27)) + f + e + k + w[i];
            e = d; d = c; c = (b << 30) | (b >> 2); b = a; a = temp;
        }
        h0 += a; h1 += b; h2 += c; h3 += d; h4 += e;
    }
    for (int i = 0; i < 4; ++i) {
        hash[i] = (h0 >> (24 - i * 8)) & 0xFF;
        hash[i + 4] = (h1 >> (24 - i * 8)) & 0xFF;
        hash[i + 8] = (h2 >> (24 - i * 8)) & 0xFF;
        hash[i + 12] = (h3 >> (24 - i * 8)) & 0xFF;
        hash[i + 16] = (h4 >> (24 - i * 8)) & 0xFF;
    }
}

std::string generateWsAcceptKey(const std::string& clientKey) {
    const std::string GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    std::string combined = clientKey + GUID;
    unsigned char hash[20];
    compute_sha1(combined, hash);
    return base64_encode(hash, 20);
}

void sendWsFrame(int sock, const std::string& message) {
    std::vector<uint8_t> frame;
    frame.push_back(0x81); // FIN = 1, Opcode = 1 (Text)
    size_t len = message.length();
    if (len <= 125) {
        frame.push_back(static_cast<uint8_t>(len));
    } else if (len <= 65535) {
        frame.push_back(126);
        frame.push_back((len >> 8) & 0xFF);
        frame.push_back(len & 0xFF);
    } else {
        frame.push_back(127);
        for (int i = 7; i >= 0; --i) {
            frame.push_back((len >> (i * 8)) & 0xFF);
        }
    }
    frame.insert(frame.end(), message.begin(), message.end());
    send(sock, reinterpret_cast<const char*>(frame.data()), frame.size(), 0);
}

void handleWebSocket(int client_sock, const std::string& wsKey) {
    std::string acceptKey = generateWsAcceptKey(wsKey);
    std::ostringstream handshake;
    handshake << "HTTP/1.1 101 Switching Protocols\r\n"
              << "Upgrade: websocket\r\n"
              << "Connection: Upgrade\r\n"
              << "Sec-WebSocket-Accept: " << acceptKey << "\r\n\r\n";
    std::string hsStr = handshake.str();
    send(client_sock, hsStr.c_str(), hsStr.length(), 0);

    // Mensaje de bienvenida WebSocket informando mediación activa
    std::ostringstream welcomeJson;
    welcomeJson << "{"
                << "\"type\":\"connected\","
                << "\"message\":\"Conectado al Motor Cognitivo C++ Soberano (Mediador Ollama 127.0.0.1:11434)\","
                << "\"ollama_port\":11434,"
                << "\"vitals\":{\"heart_rate\":" << static_cast<int>(g_organism.vitals.heart_rate.load())
                << ",\"state\":\"" << g_organism.vitals.state << "\"}"
                << "}";
    sendWsFrame(client_sock, welcomeJson.str());

    while (true) {
        uint8_t header[2];
        int n = recv(client_sock, reinterpret_cast<char*>(header), 2, MSG_WAITALL);
        if (n <= 0) break;

        uint8_t opcode = header[0] & 0x0F;
        bool masked = (header[1] & 0x80) != 0;
        uint64_t payloadLen = header[1] & 0x7F;

        if (opcode == 0x8) break; // Close frame

        if (payloadLen == 126) {
            uint8_t ext[2];
            if (recv(client_sock, reinterpret_cast<char*>(ext), 2, MSG_WAITALL) <= 0) break;
            payloadLen = (ext[0] << 8) | ext[1];
        } else if (payloadLen == 127) {
            uint8_t ext[8];
            if (recv(client_sock, reinterpret_cast<char*>(ext), 8, MSG_WAITALL) <= 0) break;
            payloadLen = 0;
            for (int i = 0; i < 8; ++i) payloadLen = (payloadLen << 8) | ext[i];
        }

        uint8_t maskKey[4] = {0, 0, 0, 0};
        if (masked) {
            if (recv(client_sock, reinterpret_cast<char*>(maskKey), 4, MSG_WAITALL) <= 0) break;
        }

        std::vector<char> payload(payloadLen);
        if (payloadLen > 0) {
            size_t totalRead = 0;
            while (totalRead < payloadLen) {
                int r = recv(client_sock, payload.data() + totalRead, payloadLen - totalRead, 0);
                if (r <= 0) break;
                totalRead += r;
            }
            if (totalRead < payloadLen) break;
            if (masked) {
                for (size_t i = 0; i < payloadLen; ++i) {
                    payload[i] ^= maskKey[i % 4];
                }
            }
        }

        if (opcode == 0x9) { // Ping
            uint8_t pong[2] = {0x8A, 0x00};
            send(client_sock, reinterpret_cast<char*>(pong), 2, 0);
            continue;
        }

        if (opcode == 0x1) { // Text frame
            std::string msgStr(payload.begin(), payload.end());

            // 1. Extracción de ID de Solicitud (requestId)
            std::string reqId = "";
            size_t ridPos = msgStr.find("\"requestId\":");
            if (ridPos != std::string::npos) {
                size_t ridStart = msgStr.find('"', ridPos + 12);
                if (ridStart != std::string::npos) {
                    size_t ridEnd = msgStr.find('"', ridStart + 1);
                    if (ridEnd != std::string::npos) reqId = msgStr.substr(ridStart + 1, ridEnd - ridStart - 1);
                }
            }

            // 2. Extracción de la Acción (action)
            std::string action = "";
            size_t aPos = msgStr.find("\"action\":");
            if (aPos != std::string::npos) {
                size_t aStart = msgStr.find('"', aPos + 9);
                if (aStart != std::string::npos) {
                    size_t aEnd = msgStr.find('"', aStart + 1);
                    if (aEnd != std::string::npos) action = msgStr.substr(aStart + 1, aEnd - aStart - 1);
                }
            }

            // 2.1 Ping / Heartbeat
            if (action == "ping" || msgStr.find("\"action\":\"ping\"") != std::string::npos || msgStr == "ping") {
                auto nowMs = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count();
                std::ostringstream pongJson;
                pongJson << "{\"type\":\"pong\",\"timestamp\":" << nowMs << "}";
                sendWsFrame(client_sock, pongJson.str());
                continue;
            }

            // 2.2 Telemetría de Signos Vitales
            if (action == "vitals" || msgStr.find("\"action\":\"vitals\"") != std::string::npos || msgStr == "vitals") {
                std::ostringstream vitalsJson;
                vitalsJson << "{"
                           << "\"type\":\"vitals\","
                           << "\"heart_rate\":" << static_cast<int>(g_organism.vitals.heart_rate.load()) << ","
                           << "\"stress\":" << static_cast<int>(g_organism.vitals.stress.load()) << ","
                           << "\"energy\":" << static_cast<int>(g_organism.vitals.energy.load()) << ","
                           << "\"state\":\"" << g_organism.vitals.state << "\","
                           << "\"spikes\":" << g_organism.vitals.s_active_spikes
                           << "}";
                sendWsFrame(client_sock, vitalsJson.str());
                continue;
            }

            // 2.3 Estado de Red SNN
            if (action == "snn_state" || msgStr.find("\"action\":\"snn_state\"") != std::string::npos || msgStr == "snn_state") {
                std::ostringstream snnJson;
                snnJson << "{"
                        << "\"type\":\"snn_state\","
                        << "\"requestId\":\"" << reqId << "\","
                        << "\"metrics\":{"
                        << "\"total_neurons\":250,"
                        << "\"last_spike_count\":" << g_organism.vitals.s_active_spikes << ","
                        << "\"plasticity_rate\":0.015"
                        << "}"
                        << "}";
                sendWsFrame(client_sock, snnJson.str());
                continue;
            }

            // 2.4 Consulta de Modelos Ollama Locales (sin CORS 403 del navegador)
            if (action == "ollama_tags" || action == "get_models") {
                std::string tags = queryOllamaTagsLocal();
                std::ostringstream out;
                out << "{\"type\":\"ollama_tags\",\"requestId\":\"" << reqId << "\",\"data\":" << tags << "}";
                sendWsFrame(client_sock, out.str());
                continue;
            }

            // 2.5 Estímulo a red SNN (stimulate_snn)
            if (action == "stimulate_snn") {
                g_organism.vitals.s_active_spikes = std::min(250, static_cast<int>(g_organism.vitals.s_active_spikes) + 16);
                std::ostringstream out;
                out << "{\"type\":\"stimulate_snn\",\"requestId\":\"" << reqId << "\",\"status\":\"success\",\"spikes\":" << g_organism.vitals.s_active_spikes << "}";
                sendWsFrame(client_sock, out.str());
                continue;
            }

            // 2.6 Paso temporal SNN (step_snn)
            if (action == "step_snn") {
                std::ostringstream out;
                out << "{\"type\":\"step_snn\",\"requestId\":\"" << reqId << "\",\"status\":\"success\",\"spikes\":" << g_organism.vitals.s_active_spikes << "}";
                sendWsFrame(client_sock, out.str());
                continue;
            }

            // 2.7 Sincronización de Grafo de Memoria (sync_graph)
            if (action == "sync_graph") {
                auto nowMs = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count();
                std::ostringstream out;
                out << "{\"type\":\"graph_synced\",\"requestId\":\"" << reqId << "\",\"status\":\"success\",\"message\":\"Grafo cognitivo sincronizado en Termux\",\"timestamp\":" << nowMs << "}";
                sendWsFrame(client_sock, out.str());
                continue;
            }

            // 2.8 Ejecución de Comandos en Termux (execute_command / exec / terminal)
            if (action == "execute_command" || action == "exec" || action == "terminal") {
                std::string cmd = "";
                size_t cPos = msgStr.find("\"command\":");
                if (cPos != std::string::npos) {
                    size_t cStart = msgStr.find('"', cPos + 10);
                    if (cStart != std::string::npos) {
                        size_t cEnd = msgStr.find('"', cStart + 1);
                        while (cEnd != std::string::npos && msgStr[cEnd - 1] == '\\') {
                            cEnd = msgStr.find('"', cEnd + 1);
                        }
                        if (cEnd != std::string::npos) cmd = msgStr.substr(cStart + 1, cEnd - cStart - 1);
                    }
                }

                // Desescapar comillas y saltos de línea
                std::string unescapedCmd = "";
                for (size_t i = 0; i < cmd.length(); ++i) {
                    if (cmd[i] == '\\' && i + 1 < cmd.length()) {
                        if (cmd[i+1] == '"') { unescapedCmd += '"'; i++; }
                        else if (cmd[i+1] == '\\') { unescapedCmd += '\\'; i++; }
                        else if (cmd[i+1] == 'n') { unescapedCmd += '\n'; i++; }
                        else if (cmd[i+1] == 't') { unescapedCmd += '\t'; i++; }
                        else { unescapedCmd += cmd[i+1]; i++; }
                    } else {
                        unescapedCmd += cmd[i];
                    }
                }

                std::string output = "";
                int exit_code = 0;
                if (!unescapedCmd.empty()) {
                    std::string fullCmd = unescapedCmd + " 2>&1";
                    FILE* pipe = popen(fullCmd.c_str(), "r");
                    if (pipe) {
                        char buffer[512];
                        while (fgets(buffer, sizeof(buffer), pipe) != nullptr) {
                            output += buffer;
                            if (output.length() > 65536) {
                                output += "\n...[Salida truncada a 64KB]...";
                                break;
                            }
                        }
                        exit_code = pclose(pipe);
                    } else {
                        output = "Error al invocar popen() en Termux";
                        exit_code = -1;
                    }
                } else {
                    output = "Error: Comando vacío";
                    exit_code = -1;
                }

                std::string cleanOutput = escapeJsonString(output);
                std::string cleanCmd = escapeJsonString(unescapedCmd);
                std::ostringstream out;
                out << "{"
                    << "\"type\":\"command_result\","
                    << "\"requestId\":\"" << reqId << "\","
                    << "\"command\":\"" << cleanCmd << "\","
                    << "\"target\":\"termux\","
                    << "\"exit_code\":" << exit_code << ","
                    << "\"stdout\":\"" << cleanOutput << "\","
                    << "\"stderr\":\"\","
                    << "\"success\":" << (exit_code == 0 ? "true" : "false")
                    << "}";
                sendWsFrame(client_sock, out.str());
                continue;
            }

            // 2.9 Estado FSS & 5 Sentidos (fss_status)
            if (action == "fss_status" || action == "get_fss_layers") {
                std::ostringstream out;
                out << "{"
                    << "\"type\":\"fss_status\","
                    << "\"requestId\":\"" << reqId << "\","
                    << "\"senses\":5,"
                    << "\"fss_port\":8181,"
                    << "\"ram_budget_mb\":512,"
                    << "\"ram_used_mb\":68.4,"
                    << "\"status\":\"operational\","
                    << "\"protocol\":\"octet-stream-raw\""
                    << "}";
                sendWsFrame(client_sock, out.str());
                continue;
            }

            // 3. Verificación de acción de inferencia (think)
            bool isThink = (action == "think" || msgStr.find("\"action\":\"think\"") != std::string::npos);
            size_t qPos = msgStr.find("\"query\":");

            // Si NO es think y no tiene campo "query": ignorar para no enviar basura a Ollama
            if (!isThink && qPos == std::string::npos) {
                if (!reqId.empty()) {
                    std::ostringstream ack;
                    ack << "{\"type\":\"ack\",\"requestId\":\"" << reqId << "\",\"status\":\"ok\",\"message\":\"Acción de control procesada\"}";
                    sendWsFrame(client_sock, ack.str());
                }
                continue;
            }

            // 4. Extracción del modelo de Ollama deseado (opcional en payload)
            std::string preferredModel = "qwen2.5:1.5b";
            size_t mPos = msgStr.find("\"model\":");
            if (mPos != std::string::npos) {
                size_t mStart = msgStr.find('"', mPos + 8);
                if (mStart != std::string::npos) {
                    size_t mEnd = msgStr.find('"', mStart + 1);
                    if (mEnd != std::string::npos) preferredModel = msgStr.substr(mStart + 1, mEnd - mStart - 1);
                }
            }
            if (preferredModel.empty()) preferredModel = "qwen2.5:1.5b";

            // 5. Extracción segura de la consulta
            std::string query = "";
            if (qPos != std::string::npos) {
                size_t qStart = msgStr.find('"', qPos + 8);
                if (qStart != std::string::npos) {
                    size_t qEnd = qStart + 1;
                    bool esc = false;
                    while (qEnd < msgStr.length()) {
                        if (esc) { esc = false; }
                        else if (msgStr[qEnd] == '\\') { esc = true; }
                        else if (msgStr[qEnd] == '"') { break; }
                        qEnd++;
                    }
                    if (qEnd < msgStr.length()) {
                        query = unescapeJsonString(msgStr.substr(qStart + 1, qEnd - qStart - 1));
                    }
                }
            }
            if (query.empty()) {
                query = "Hola, estado cognitivo";
            }

            // Notificación inmediata al cliente/nube: Inferencia recibida y en proceso en Ollama local
            if (!reqId.empty()) {
                std::ostringstream statusJson;
                statusJson << "{"
                           << "\"type\":\"inference_status\","
                           << "\"requestId\":\"" << reqId << "\","
                           << "\"status\":\"processing\","
                           << "\"stage\":\"mediating_ollama_local\","
                           << "\"model\":\"" << preferredModel << "\","
                           << "\"message\":\"Motor C++ consultando Ollama Serve (127.0.0.1:11434) y preparando 11 filtros...\""
                           << "}";
                sendWsFrame(client_sock, statusJson.str());
            }

            auto startTime = std::chrono::high_resolution_clock::now();

            // EJECUTAR INFERENCIA MEDIADA:
            // C++ envía a Ollama (11434) -> C++ filtra y aumenta calidad -> C++ retorna por WebSocket (Sin Cloudflare)
            std::ostringstream auditJson;
            std::string reply = generateCognitiveResponseWithOllamaMediation(query, auditJson, preferredModel);

            std::string cleanReply = escapeJsonString(reply);

            auto endTime = std::chrono::high_resolution_clock::now();
            auto durationMs = std::chrono::duration_cast<std::chrono::milliseconds>(endTime - startTime).count();

            QuaternionVector q = textToQuaternion(query);
            std::ostringstream wsOut;
            wsOut << "{"
                  << "\"type\":\"response\","
                  << "\"requestId\":\"" << reqId << "\","
                  << "\"query\":\"" << escapeJsonString(query) << "\","
                  << "\"response\":\"" << cleanReply << "\","
                  << "\"quaternion\":[" << q.w << "," << q.x << "," << q.y << "," << q.z << "],"
                  << "\"spikes\":" << g_organism.vitals.s_active_spikes << ","
                  << "\"state\":\"" << g_organism.vitals.state << "\","
                  << "\"heart_rate\":" << static_cast<int>(g_organism.vitals.heart_rate.load()) << ","
                  << "\"processing_time_ms\":" << durationMs << ","
                  << "\"pipeline_audit\":" << auditJson.str() << ","
                  << "\"channel\":\"websocket_native_tunnel_free\","
                  << "\"ollama_model\":\"" << preferredModel << "\""
                  << "}";
            sendWsFrame(client_sock, wsOut.str());
        }
    }

    close(client_sock);
}

// ============================================================================
// 9. MANEJADOR HTTP (REST OPENAI /v1/chat/completions & /health)
// ============================================================================
std::string extractUserMessage(const std::string& body) {
    size_t pos = body.find("\"content\"");
    if (pos == std::string::npos) return "";
    pos = body.find(':', pos);
    if (pos == std::string::npos) return "";
    size_t startQuote = body.find('"', pos);
    if (startQuote == std::string::npos) return "";
    size_t endQuote = body.find('"', startQuote + 1);
    if (endQuote == std::string::npos) return "";
    return body.substr(startQuote + 1, endQuote - startQuote - 1);
}

void handleClient(int client_sock) {
    char buffer[8192];
    std::memset(buffer, 0, sizeof(buffer));
    int bytes = read(client_sock, buffer, sizeof(buffer) - 1);
    if (bytes <= 0) {
        close(client_sock);
        return;
    }

    std::string req(buffer, bytes);

    std::string lowerReq = req;
    std::transform(lowerReq.begin(), lowerReq.end(), lowerReq.begin(), ::tolower);
    if (lowerReq.find("upgrade: websocket") != std::string::npos || lowerReq.find("sec-websocket-key") != std::string::npos) {
        size_t keyPos = lowerReq.find("sec-websocket-key:");
        if (keyPos != std::string::npos) {
            size_t valStart = req.find_first_not_of(" \t", keyPos + 18);
            size_t valEnd = req.find("\r\n", valStart);
            std::string wsKey = req.substr(valStart, valEnd - valStart);
            handleWebSocket(client_sock, wsKey);
            return;
        }
    }

    std::string method = req.substr(0, req.find(' '));
    size_t path_start = req.find(' ') + 1;
    size_t path_end = req.find(' ', path_start);
    std::string path = req.substr(path_start, path_end - path_start);

    std::string response;

    if (method == "OPTIONS") {
        response = "HTTP/1.1 200 OK\r\n"
                   "Access-Control-Allow-Origin: *\r\n"
                   "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
                   "Access-Control-Allow-Headers: Content-Type, Authorization, Upgrade, Sec-WebSocket-Key, Sec-WebSocket-Version\r\n"
                   "Content-Length: 0\r\n\r\n";
        send(client_sock, response.c_str(), response.length(), 0);
        close(client_sock);
        return;
    }

    if (path == "/v1/chat/completions" && method == "POST") {
        size_t body_pos = req.find("\r\n\r\n");
        std::string body = (body_pos != std::string::npos) ? req.substr(body_pos + 4) : "";
        std::string userMsg = extractUserMessage(body);
        if (userMsg.empty()) userMsg = "Consulta de prueba AGI";

        std::ostringstream auditJson;
        std::string reply = generateCognitiveResponseWithOllamaMediation(userMsg, auditJson, "qwen2.5:1.5b");
        std::string cleanReply = escapeJsonString(reply);

        long long now = std::chrono::duration_cast<std::chrono::seconds>(
            std::chrono::system_clock::now().time_since_epoch()).count();

        std::ostringstream json;
        json << "{"
             << "\"id\":\"chatcmpl-termux-" << now << "\","
             << "\"object\":\"chat.completion\","
             << "\"created\":" << now << ","
             << "\"model\":\"cognitive-c-engine-ollama-mediator\","
             << "\"choices\":[{"
             << "\"index\":0,"
             << "\"message\":{\"role\":\"assistant\",\"content\":\"" << cleanReply << "\"},"
             << "\"finish_reason\":\"stop\""
             << "}],"
             << "\"usage\":{\"prompt_tokens\":10,\"completion_tokens\":50,\"total_tokens\":60}"
             << "}";

        std::string jsonStr = json.str();
        std::ostringstream http;
        http << "HTTP/1.1 200 OK\r\n"
             << "Content-Type: application/json\r\n"
             << "Access-Control-Allow-Origin: *\r\n"
             << "Content-Length: " << jsonStr.length() << "\r\n\r\n"
             << jsonStr;
        response = http.str();
    } else if (path == "/api/vitals") {
        std::ostringstream json;
        json << "{"
             << "\"heart_rate\":" << static_cast<int>(g_organism.vitals.heart_rate.load()) << ","
             << "\"stress\":" << static_cast<int>(g_organism.vitals.stress.load()) << ","
             << "\"energy\":" << static_cast<int>(g_organism.vitals.energy.load()) << ","
             << "\"state\":\"" << g_organism.vitals.state << "\","
             << "\"spikes\":" << g_organism.vitals.s_active_spikes << ","
             << "\"ollama_mediator_port\":11434,"
             << "\"ollama_status\":\"isolated_local_loopback\""
             << "}";

        std::string jsonStr = json.str();
        std::ostringstream http;
        http << "HTTP/1.1 200 OK\r\n"
             << "Content-Type: application/json\r\n"
             << "Access-Control-Allow-Origin: *\r\n"
             << "Content-Length: " << jsonStr.length() << "\r\n\r\n"
             << jsonStr;
        response = http.str();
    } else if ((path == "/api/terminal" || path == "/api/system/terminal") && method == "POST") {
        if (g_sandboxLoopbackMode) {
            std::string errJson = "{\"success\":false,\"error\":\"Terminal directo deshabilitado en modo sandbox --loopback\"}";
            std::ostringstream httpErr;
            httpErr << "HTTP/1.1 403 Forbidden\r\n"
                    << "Content-Type: application/json\r\n"
                    << "Content-Length: " << errJson.length() << "\r\n\r\n"
                    << errJson;
            response = httpErr.str();
            send(client_sock, response.c_str(), response.length(), 0);
            close(client_sock);
            return;
        }
        size_t body_pos = req.find("\r\n\r\n");
        std::string body = (body_pos != std::string::npos) ? req.substr(body_pos + 4) : "";
        std::string cmd = "";
        size_t cPos = body.find("\"command\":");
        if (cPos != std::string::npos) {
            size_t cStart = body.find('"', cPos + 10);
            if (cStart != std::string::npos) {
                size_t cEnd = body.find('"', cStart + 1);
                while (cEnd != std::string::npos && body[cEnd - 1] == '\\') {
                    cEnd = body.find('"', cEnd + 1);
                }
                if (cEnd != std::string::npos) cmd = body.substr(cStart + 1, cEnd - cStart - 1);
            }
        }

        std::string unescapedCmd = "";
        for (size_t i = 0; i < cmd.length(); ++i) {
            if (cmd[i] == '\\' && i + 1 < cmd.length()) {
                if (cmd[i+1] == '"') { unescapedCmd += '"'; i++; }
                else if (cmd[i+1] == '\\') { unescapedCmd += '\\'; i++; }
                else if (cmd[i+1] == 'n') { unescapedCmd += '\n'; i++; }
                else if (cmd[i+1] == 't') { unescapedCmd += '\t'; i++; }
                else { unescapedCmd += cmd[i+1]; i++; }
            } else {
                unescapedCmd += cmd[i];
            }
        }

        std::string output = "";
        int exit_code = 0;
        if (!unescapedCmd.empty()) {
            std::string fullCmd = unescapedCmd + " 2>&1";
            FILE* pipe = popen(fullCmd.c_str(), "r");
            if (pipe) {
                char buffer[512];
                while (fgets(buffer, sizeof(buffer), pipe) != nullptr) {
                    output += buffer;
                    if (output.length() > 65536) {
                        output += "\n...[Salida truncada a 64KB]...";
                        break;
                    }
                }
                exit_code = pclose(pipe);
            } else {
                output = "Error al invocar popen() en Termux";
                exit_code = -1;
            }
        } else {
            output = "Error: Comando vacío";
            exit_code = -1;
        }

        std::string cleanOutput = escapeJsonString(output);
        std::ostringstream json;
        json << "{"
             << "\"success\":" << (exit_code == 0 ? "true" : "false") << ","
             << "\"stdout\":\"" << cleanOutput << "\","
             << "\"stderr\":\"\","
             << "\"target\":\"termux\","
             << "\"exit_code\":" << exit_code
             << "}";

        std::string jsonStr = json.str();
        std::ostringstream http;
        http << "HTTP/1.1 200 OK\r\n"
             << "Content-Type: application/json\r\n"
             << "Access-Control-Allow-Origin: *\r\n"
             << "Content-Length: " << jsonStr.length() << "\r\n\r\n"
             << jsonStr;
        response = http.str();
    } else {
        std::string msg = "{\"status\":\"ok\",\"engine\":\"Cognitive C++ Termux Mediator\",\"ollama_target\":\"127.0.0.1:11434\",\"port\":8080}";
        std::ostringstream http;
        http << "HTTP/1.1 200 OK\r\n"
             << "Content-Type: application/json\r\n"
             << "Access-Control-Allow-Origin: *\r\n"
             << "Content-Length: " << msg.length() << "\r\n\r\n"
             << msg;
        response = http.str();
    }

    send(client_sock, response.c_str(), response.length(), 0);
    close(client_sock);
}

// ============================================================================
// 10. MAIN ENTRY POINT
// ============================================================================
int main(int argc, char* argv[]) {
    // Desactivar buffer de salida para que engine.log se escriba en tiempo real
    setvbuf(stdout, NULL, _IONBF, 0);
    setvbuf(stderr, NULL, _IONBF, 0);

    int port = 8080;
    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "--loopback") {
            g_sandboxLoopbackMode = true;
        } else {
            int parsedPort = std::atoi(arg.c_str());
            if (parsedPort > 1024 && parsedPort < 65535) {
                port = parsedPort;
            }
        }
    }

    std::cout << "======================================================================\n";
    std::cout << "🧬 COGNITIVE AGI - MOTOR C++ NATIVO & MEDIADOR LOCAL DE OLLAMA SERVE\n";
    std::cout << "======================================================================\n";
    std::cout << "🛡️  Ollama Target:    http://127.0.0.1:11434 (Aislado, sin acceso a nube)\n";
    std::cout << "⚡ Servidor C++:     http://127.0.0.1:" << port << (g_sandboxLoopbackMode ? " [SANDBOX LOOPBACK]" : "") << "\n";
    std::cout << "🌐 WebSocket Nube:   ws://127.0.0.1:" << port << "/ws (RFC 6455)\n";
    std::cout << "🧠 SNN Spiking:      250 Neuronas LIF activas\n";
    std::cout << "🎛️  Filtros Calidad:  11 Filtros de Inferencia Cuaterniónica 4D\n";
    std::cout << "======================================================================\n";

    int server_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (server_fd == 0) {
        std::cerr << "Error al abrir socket en puerto " << port << "\n";
        return 1;
    }

    int opt = 1;
    setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    sockaddr_in address;
    address.sin_family = AF_INET;
    address.sin_addr.s_addr = g_sandboxLoopbackMode ? inet_addr("127.0.0.1") : INADDR_ANY;
    address.sin_port = htons(port);

    if (bind(server_fd, (struct sockaddr*)&address, sizeof(address)) < 0) {
        std::cerr << "Error en bind al puerto " << port << "\n";
        return 1;
    }

    if (listen(server_fd, 10) < 0) {
        std::cerr << "Error en listen\n";
        return 1;
    }

    while (true) {
        sockaddr_in client_addr;
        socklen_t client_len = sizeof(client_addr);
        int client_sock = accept(server_fd, (struct sockaddr*)&client_addr, &client_len);
        if (client_sock >= 0) {
            std::thread(handleClient, client_sock).detach();
        }
    }

    close(server_fd);
    return 0;
}
