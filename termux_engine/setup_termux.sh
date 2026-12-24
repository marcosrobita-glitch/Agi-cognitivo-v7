#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🧬 COGNITIVE AGI v7.3 - INSTALADOR Y COMPILADOR NATIVO C++ PARA TERMUX (ANDROID)
# Motor C++ Nativo (ws://127.0.0.1:8080/ws) + Mediador Soberano Ollama (11434)
# ==============================================================================

set -e

BOLD='\033[1m'
EMERALD='\033[38;5;48m'
CYAN='\033[38;5;51m'
AMBER='\033[38;5;214m'
ROSE='\033[38;5;197m'
RESET='\033[0m'

echo -e "${EMERALD}"
echo "=========================================================="
echo "🧠 COGNITIVE AGI - MOTOR C++ NATIVO & MEDIADOR TERMUX"
echo "=========================================================="
echo -e "${RESET}"

# 1. Evitar que Android suspenda el proceso en segundo plano
if command -v termux-wake-lock &> /dev/null; then
    echo -e "${CYAN}⚡ [Paso 1/5] Activando termux-wake-lock (CPU persistente)...${RESET}"
    termux-wake-lock
else
    echo -e "${AMBER}ℹ️ [Paso 1/5] termux-wake-lock no encontrado, continuando...${RESET}"
fi

# 2. Actualizar paquetes e instalar dependencias esenciales de compilación
echo -e "${CYAN}📦 [Paso 2/5] Verificando dependencias (clang, make, cmake, curl, git)...${RESET}"
REQUIRED_PKGS=("clang" "make" "cmake" "git" "curl")
MISSING_PKGS=()

for pkg in "${REQUIRED_PKGS[@]}"; do
    CMD_CHECK="$pkg"
    if [ "$pkg" = "clang" ]; then CMD_CHECK="clang++"; fi
    if ! command -v "$CMD_CHECK" &> /dev/null; then
        MISSING_PKGS+=("$pkg")
    fi
done

if [ ${#MISSING_PKGS[@]} -gt 0 ]; then
    echo -e "${AMBER}⚡ Instalando paquetes faltantes: ${MISSING_PKGS[*]}...${RESET}"
    pkg update -y || true
    pkg install -y "${MISSING_PKGS[@]}" || apt-get install -y "${MISSING_PKGS[@]}" || true
else
    echo -e "${EMERALD}✓ Todas las herramientas de compilación están listas.${RESET}"
fi

# Selector de compilador C++
COMPILER="clang++"
if ! command -v clang++ &> /dev/null; then
    if command -v g++ &> /dev/null; then
        COMPILER="g++"
    else
        echo -e "${ROSE}❌ Ni clang++ ni g++ disponibles. Ejecuta: pkg install clang${RESET}"
        exit 1
    fi
fi
echo -e "🔧 Compilador C++: $($COMPILER --version | head -n 1)"

# 3. Verificación y orquestación de Ollama en 127.0.0.1:11434
echo -e "${CYAN}🦙 [Paso 3/5] Verificando servicio Ollama Local (127.0.0.1:11434)...${RESET}"
if command -v ollama &> /dev/null; then
    if ! curl -s --max-time 2 http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
        echo -e "${AMBER}⚡ Iniciando 'ollama serve' en segundo plano...${RESET}"
        OLLAMA_ORIGINS="*" OLLAMA_HOST="127.0.0.1:11434" nohup ollama serve > "$HOME/.ollama_serve.log" 2>&1 &
        sleep 2
    fi
    if curl -s --max-time 2 http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
        echo -e "${EMERALD}✓ Ollama activo y respondiendo en 127.0.0.1:11434.${RESET}"
        # Verificar si qwen2.5:1.5b está presente
        if ! ollama list 2>/dev/null | grep -q "qwen2.5:1.5b"; then
            echo -e "${AMBER}⬇️ Descargando modelo ultra-rápido qwen2.5:1.5b para Termux...${RESET}"
            ollama pull qwen2.5:1.5b || true
        else
            echo -e "${EMERALD}✓ Modelo qwen2.5:1.5b listo para inferencia.${RESET}"
        fi
    else
        echo -e "${AMBER}ℹ️ Ollama instalado pero no respondió en puerto 11434 (se usará motor C++ puro de respaldo).${RESET}"
    fi
else
    echo -e "${AMBER}ℹ️ Ollama no detectado en el PATH. El motor C++ funcionará con su red neuronal SNN local.${RESET}"
fi

# 4. Compilación de alto rendimiento con optimización O3 y multihilo (-latomic)
echo -e "${CYAN}⚙️ [Paso 4/5] Compilando motor cognitivo C++ (SNN 250 Neuronas + 11 Filtros)...${RESET}"
if [ ! -f "cognitive_engine.cpp" ]; then
    echo -e "${ROSE}❌ No se encontró cognitive_engine.cpp en $(pwd).${RESET}"
    exit 1
fi

echo -e "   ⚡ Ejecutando: $COMPILER -std=c++17 -O3 -pthread cognitive_engine.cpp -latomic -o cognitive_engine"
if ! $COMPILER -std=c++17 -O3 -pthread cognitive_engine.cpp -latomic -o cognitive_engine 2>&1; then
    echo -e "${AMBER}⚠️ Reintentando compilación sin -latomic...${RESET}"
    $COMPILER -std=c++17 -O2 -pthread cognitive_engine.cpp -o cognitive_engine
fi

if [ ! -f "./cognitive_engine" ]; then
    echo -e "${ROSE}❌ Error en la compilación de cognitive_engine.${RESET}"
    exit 1
fi
chmod +x cognitive_engine
echo -e "${EMERALD}✅ Compilación completada con éxito.${RESET}"

# 5. Arranque y monitoreo
echo ""
echo -e "${EMERALD}==========================================================${RESET}"
echo -e "${BOLD}🚀 MOTOR COGNITIVO C++ CON SOBERANÍA LOCAL LISTO${RESET}"
echo -e "📡 WebSocket Nube:  ws://127.0.0.1:8080/ws"
echo -e "🌐 REST API:        http://127.0.0.1:8080/v1"
echo -e "🛡️  Ollama Local:    http://127.0.0.1:11434 (Aislado sin exposición)"
echo -e "${EMERALD}==========================================================${RESET}"
echo ""
echo -e "${CYAN}🔥 [Paso 5/5] Arrancando servidor en tiempo real...${RESET}"
pkill -f cognitive_engine 2>/dev/null || true
sleep 0.5
./cognitive_engine
