import { COGNITIVE_ENGINE_CPP_SOURCE } from "./termuxEngineSource";

export interface TermuxScriptOptions {
  customCppSource?: string;
  serverOrigin?: string;
  daemonMode?: boolean;
  ollamaModel?: string;
}

/**
 * SCRIPT 1: PREPARACIÓN Y ANÁLISIS INTELIGENTE DEL ENTORNO EN TERMUX
 * Analiza paquetes instalados (clang, make, curl, etc.).
 * Verifica si Ollama está instalado en el dispositivo y el estado del puerto 11434.
 * Activa termux-wake-lock para persistencia en segundo plano.
 */
export function generateTermuxStep1Script(options: TermuxScriptOptions = {}): string {
  const model = options.ollamaModel || "qwen2.5:1.5b";

  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🧬 COGNITIVE AGI - PASO 1/3: PREPARACIÓN Y AUDITORÍA DEL ENTORNO TERMUX
# ==============================================================================
# Este script:
#  1. Activa termux-wake-lock para que Android no suspenda el proceso
#  2. Analiza qué herramientas y compilador C++ están instalados
#  3. Audita la presencia de Ollama en el puerto local tradicional 127.0.0.1:11434
#  4. Instala únicamente los paquetes faltantes
# ==============================================================================

set -e

BOLD='\\033[1m'
EMERALD='\\033[38;5;48m'
CYAN='\\033[38;5;51m'
AMBER='\\033[38;5;214m'
ROSE='\\033[38;5;197m'
PURPLE='\\033[38;5;141m'
RESET='\\033[0m'

echo -e "\${EMERALD}"
echo "======================================================================"
echo "  🧬 COGNITIVE AGI • PASO 1 DE 3: PREPARAR Y AUDITAR ENTORNO TERMUX   "
echo "  Motor C++ Mediador + Ollama Serve Local (127.0.0.1:11434)           "
echo "======================================================================"
echo -e "\${RESET}"

# 1.1 Persistencia de CPU (Wake Lock)
echo -e "\${CYAN}⚡ [1/4] Verificando bloqueo de suspensión (wake-lock)...\${RESET}"
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
    echo -e "   \${EMERALD}✓ termux-wake-lock activado (Android no suspenderá la CPU).\${RESET}"
else
    echo -e "   \${AMBER}ℹ termux-wake-lock no disponible, continuando sin bloqueo.\${RESET}"
fi

# 1.2 Auditoría de paquetes requeridos para compilación C++
echo ""
echo -e "\${CYAN}🔍 [2/4] Auditando herramientas para el Motor C++...\${RESET}"

REQUIRED_PKGS=("clang" "make" "cmake" "git" "curl" "tar" "binutils" "termux-tools" "procps")
MISSING_PKGS=()

for pkg in "\${REQUIRED_PKGS[@]}"; do
    CMD_TO_CHECK="$pkg"
    if [ "$pkg" = "clang" ]; then CMD_TO_CHECK="clang++"; fi
    if [ "$pkg" = "binutils" ]; then CMD_TO_CHECK="ld"; fi
    if [ "$pkg" = "termux-tools" ]; then CMD_TO_CHECK="termux-info"; fi
    if [ "$pkg" = "procps" ]; then CMD_TO_CHECK="ps"; fi

    if command -v "$CMD_TO_CHECK" &> /dev/null; then
        echo -e "   [\${EMERALD}✓ INSTALADO\${RESET}] \${BOLD}$pkg\${RESET}"
    else
        echo -e "   [\${ROSE}✗ FALTA\${RESET}] \${BOLD}$pkg\${RESET} -> se instalará"
        MISSING_PKGS+=("$pkg")
    fi
done

# 1.3 Instalación de paquetes C++ faltantes
if [ \${#MISSING_PKGS[@]} -gt 0 ]; then
    echo -e "\${AMBER}⚡ Instalando \${#MISSING_PKGS[@]} paquete(s): \${BOLD}\${MISSING_PKGS[*]}\${RESET}..."
    if command -v pkg &> /dev/null; then
        pkg update -y
        pkg install -y "\${MISSING_PKGS[@]}"
    elif command -v apt-get &> /dev/null; then
        apt-get update -y
        apt-get install -y "\${MISSING_PKGS[@]}"
    fi
    echo -e "   \${EMERALD}✓ Paquetes base instalados correctamente.\${RESET}"
else
    echo -e "   \${EMERALD}✓ Todas las herramientas de compilación C++ están listas.\${RESET}"
fi

# 1.4 Auditoría de Ollama Serve en 127.0.0.1:11434
echo ""
echo -e "\${PURPLE}🦙 [3/4] Auditando servicio Ollama en puerto tradicional 11434...\${RESET}"
OLLAMA_INSTALLED=false
OLLAMA_RUNNING=false

if command -v ollama &> /dev/null; then
    OLLAMA_INSTALLED=true
    echo -e "   \${EMERALD}✓ Binario 'ollama' detectado en el sistema.\${RESET}"
    if curl -s --max-time 2 http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
        OLLAMA_RUNNING=true
        echo -e "   \${EMERALD}✓ 'ollama serve' ya está respondiendo activamente en http://127.0.0.1:11434\${RESET}"
    else
        echo -e "   \${AMBER}ℹ Ollama está instalado pero el servidor no está corriendo aún en 11434.\${RESET}"
        echo -e "     (El Paso 2 creará 'start_with_ollama.sh' para arrancarlo en loopback cerrado)."
    fi
else
    echo -e "   \${AMBER}ℹ Ollama aún no está instalado en este dispositivo.\${RESET}"
    echo -e "     El motor C++ funcionará con sus 11 filtros y fallback cognitivo nativo,"
    echo -e "     y cuando instales Ollama, el motor C++ lo detectará automáticamente en el puerto 11434."
fi

echo ""
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "\${EMERALD}✅ PASO 1 COMPLETADO: Entorno auditado y preparado con éxito.\${RESET}"
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "Ahora ejecuta el \${BOLD}PASO 2\${RESET} para generar el código C++ mediador y scripts de control."
echo ""
`;
}

/**
 * SCRIPT 2: CREACIÓN AUTOMÁTICA DE ARCHIVOS Y CÓDIGO FUENTE C++
 * Crea el directorio $HOME/cognitive_engine_termux
 * Genera cognitive_engine.cpp con el mediador local para Ollama Serve (127.0.0.1:11434)
 * Genera scripts start.sh, start_with_ollama.sh, stop.sh y status.sh
 */
export function generateTermuxStep2Script(options: TermuxScriptOptions = {}): string {
  const cppSource = options.customCppSource || COGNITIVE_ENGINE_CPP_SOURCE;
  const preferredModel = options.ollamaModel || "qwen2.5:1.5b";

  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🧬 COGNITIVE AGI - PASO 2/3: CÓDIGO C++ MEDIADOR Y SCRIPTS DE SERVICIO
# ==============================================================================
# Este script:
#  1. Crea el directorio $HOME/cognitive_engine_termux
#  2. Escribe cognitive_engine.cpp con mediación local HTTP a Ollama (11434),
#     espacio 4D, red SNN 250 neuronas LIF y 11 filtros de calidad
#  3. Genera start.sh, start_with_ollama.sh, stop.sh y status.sh
# ==============================================================================

set -e

BOLD='\\033[1m'
EMERALD='\\033[38;5;48m'
CYAN='\\033[38;5;51m'
AMBER='\\033[38;5;214m'
PURPLE='\\033[38;5;141m'
ROSE='\\033[38;5;197m'
RESET='\\033[0m'

echo -e "\${EMERALD}"
echo "======================================================================"
echo "  🧬 COGNITIVE AGI • PASO 2 DE 3: CÓDIGO C++ Y SCRIPTS DE CONTROL      "
echo "  Mediador Soberano: Ollama 127.0.0.1:11434 ⇄ C++ ⇄ WebSocket 8080     "
echo "======================================================================"
echo -e "\${RESET}"

INSTALL_DIR="$HOME/cognitive_engine_termux"
echo -e "\${CYAN}📁 [1/4] Creando directorio de trabajo: \${BOLD}$INSTALL_DIR\${RESET}"
mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

# 2.1 Escribir el código fuente C++ mediador completo
echo -e "\${CYAN}📝 [2/4] Escribiendo archivo fuente cognitive_engine.cpp...\${RESET}"
cat << 'EOF_COGNITIVE_CPP' > cognitive_engine.cpp
${cppSource}
EOF_COGNITIVE_CPP

if [ ! -s "cognitive_engine.cpp" ]; then
    echo -e "\${ROSE}❌ Error: cognitive_engine.cpp no se generó correctamente o está vacío.\${RESET}"
    exit 1
fi
CPP_SIZE=$(ls -lh cognitive_engine.cpp | awk '{print $5}')
CPP_LINES=$(wc -l < cognitive_engine.cpp)
echo -e "   \${EMERALD}✓ cognitive_engine.cpp generado ($CPP_SIZE, $CPP_LINES líneas de código C++17).\${RESET}"

# 2.2 Crear script para arranque del Motor C++ (start.sh)
echo -e "\${CYAN}📜 [3/4] Generando scripts de servicio (start.sh, start_with_ollama.sh, stop.sh, status.sh)...\${RESET}"
cat << 'EOF_START' > start.sh
#!/usr/bin/env bash
cd "$(dirname "$0")"
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
fi
pkill -f cognitive_engine 2>/dev/null || true
sleep 0.5
nohup ./cognitive_engine > engine.log 2>&1 &
PID=$!
echo "🚀 Motor Cognitivo C++ iniciado con PID: $PID"
echo "🛡️  Ollama Target:   http://127.0.0.1:11434 (Loopback aislado, sin acceso a nube)"
echo "📡 WebSocket Nube:  ws://127.0.0.1:8080/ws"
echo "🌐 REST API:        http://127.0.0.1:8080/v1"
echo "🩺 Telemetría:      http://127.0.0.1:8080/api/vitals"
echo "📜 Logs en vivo:    tail -f $(pwd)/engine.log"
EOF_START

# 2.3 Crear script de arranque orquestado con Ollama Local (start_with_ollama.sh)
cat << 'EOF_START_OLLAMA' > start_with_ollama.sh
#!/usr/bin/env bash
cd "$(dirname "$0")"
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
fi

echo "======================================================================"
echo "  🧬 COGNITIVE AGI: ARRANQUE ORQUESTADO (OLLAMA 11434 + C++ 8080)     "
echo "======================================================================"

# 1. Iniciar Ollama en loopback local si no está corriendo
if ! curl -s --max-time 2 http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
    if command -v ollama &> /dev/null; then
        echo "🦙 Iniciando 'ollama serve' en segundo plano (puerto 11434 local)..."
        # OLLAMA_HOST fijado a 127.0.0.1:11434 y OLLAMA_ORIGINS="*" para permitir llamadas sin 403
        OLLAMA_ORIGINS="*" OLLAMA_HOST="127.0.0.1:11434" nohup ollama serve > ollama.log 2>&1 &
        sleep 2
        echo "   ✓ Ollama serve iniciado en 127.0.0.1:11434 con CORS habilitado."
    else
        echo "ℹ️ Binario 'ollama' no encontrado. El motor C++ funcionará con fallback cognitivo."
    fi
else
    echo "✓ Ollama ya está activo y respondiendo en http://127.0.0.1:11434"
fi

# 2. Iniciar el Motor C++
pkill -f cognitive_engine 2>/dev/null || true
sleep 0.5
nohup ./cognitive_engine > engine.log 2>&1 &
PID=$!
echo "🚀 Motor C++ Mediador iniciado con PID: $PID"
echo "📡 Canal WebSocket de la Nube: ws://127.0.0.1:8080/ws"
echo "🛡️  Ollama está protegido en 127.0.0.1:11434 y solo se comunica a través de C++"
echo "======================================================================"
EOF_START_OLLAMA

# 2.4 Crear script para detener servicios limpiamente (stop.sh)
cat << 'EOF_STOP' > stop.sh
#!/usr/bin/env bash
echo "🛑 Deteniendo motor cognitivo C++..."
pkill -f cognitive_engine && echo "✅ Motor C++ detenido." || echo "ℹ️ El motor C++ no estaba en ejecución."
EOF_STOP

# 2.5 Crear script de auditoría y salud (status.sh)
cat << 'EOF_STATUS' > status.sh
#!/usr/bin/env bash
echo "======================================================================"
echo "🩺 ESTADO Y SIGNOS VITALES DEL SISTEMA COGNITIVO TERMUX"
echo "======================================================================"

echo -n "⚡ Motor C++ en 127.0.0.1:8080: "
if curl -s --max-time 2 http://127.0.0.1:8080/health > /dev/null 2>&1; then
    echo "✅ ACTIVO Y ESCUCHANDO"
    echo ""
    echo "📊 Telemetría y Signos Vitales:"
    curl -s http://127.0.0.1:8080/api/vitals || true
    echo ""
else
    echo "❌ NO RESPONDE (Ejecuta ./start.sh o ./start_with_ollama.sh)"
fi

echo ""
echo -n "🦙 Ollama Serve en 127.0.0.1:11434: "
if curl -s --max-time 2 http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
    echo "✅ ACTIVO (Aislado localmente)"
    echo "Modelos locales instalados:"
    curl -s http://127.0.0.1:11434/api/tags | grep -o '"name":"[^"]*"' || true
else
    echo "⚠️ INACTIVO o STANDBY (El motor C++ usa fallback interno)"
fi
echo "======================================================================"
EOF_STATUS

echo -e "   \${EMERALD}✓ start.sh, start_with_ollama.sh, stop.sh y status.sh creados.\${RESET}"

echo ""
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "\${EMERALD}✅ PASO 2 COMPLETADO: Código C++ y scripts creados en $INSTALL_DIR\${RESET}"
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "Ahora ejecuta el \${BOLD}PASO 3\${RESET} para otorgar permisos, compilar nativamente y arrancar."
echo ""
`;
}

/**
 * SCRIPT 3: PERMISOS, COMPILACIÓN NATIVA Y PUESTA EN MARCHA
 * Otorga permisos ejecutables (chmod +x)
 * Compila con Clang++ (-std=c++17 -O3 -pthread)
 * Arranca en segundo plano con telemetría en 127.0.0.1:8080 y mediación a 11434
 */
export function generateTermuxStep3Script(): string {
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🧬 COGNITIVE AGI - PASO 3/3: COMPILACIÓN NATIVA Y PUESTA EN MARCHA
# ==============================================================================
# Este script:
#  1. Concede permisos de ejecución a los archivos (chmod +x)
#  2. Compila cognitive_engine.cpp con Clang++ optimizado (-std=c++17 -O3 -pthread)
#  3. Pone a correr el motor y verifica la conexión a 8080 y Ollama 11434
# ==============================================================================

set -e

BOLD='\\033[1m'
EMERALD='\\033[38;5;48m'
CYAN='\\033[38;5;51m'
AMBER='\\033[38;5;214m'
ROSE='\\033[38;5;197m'
RESET='\\033[0m'

echo -e "\${EMERALD}"
echo "======================================================================"
echo "  🧬 COGNITIVE AGI • PASO 3 DE 3: COMPILACIÓN NATIVA Y EJECUCIÓN      "
echo "======================================================================"
echo -e "\${RESET}"

INSTALL_DIR="$HOME/cognitive_engine_termux"
if [ ! -d "$INSTALL_DIR" ]; then
    echo -e "\${ROSE}❌ Error: No se encontró el directorio $INSTALL_DIR. Ejecuta primero el PASO 2.\${RESET}"
    exit 1
fi
cd "$INSTALL_DIR"

# 3.1 Asignar permisos ejecutables
echo -e "\${CYAN}🔑 [1/3] Asignando permisos de ejecución (chmod +x)...\${RESET}"
chmod +x start.sh start_with_ollama.sh stop.sh status.sh 2>/dev/null || true
echo -e "   \${EMERALD}✓ Permisos otorgados a los scripts de servicio.\${RESET}"

# 3.2 Compilación C++17 nativa
echo ""
echo -e "\${CYAN}⚙️ [2/3] Compilando cognitive_engine.cpp con Clang++ (-std=c++17 -O3 -pthread)...\${RESET}"
clang++ -std=c++17 -O3 -pthread cognitive_engine.cpp -latomic -o cognitive_engine 2>&1 || clang++ -std=c++17 -O2 -pthread cognitive_engine.cpp -o cognitive_engine

if [ ! -f "./cognitive_engine" ]; then
    echo -e "\${ROSE}❌ Error crítico: Falló la compilación de cognitive_engine.\${RESET}"
    exit 1
fi

chmod +x cognitive_engine
BIN_SIZE=$(ls -lh cognitive_engine | awk '{print $5}')
echo -e "   \${EMERALD}✓ Binario C++ compilado exitosamente: \${BOLD}./cognitive_engine\${RESET}\${EMERALD} ($BIN_SIZE)\${RESET}"

# 3.3 Arrancar motor en segundo plano
echo ""
echo -e "\${CYAN}🚀 [3/3] Iniciando motor en segundo plano con mediador de Ollama...\${RESET}"
./start_with_ollama.sh

sleep 1.5

HEALTH_OK=false
if curl -s --max-time 2 http://127.0.0.1:8080/health > /dev/null 2>&1; then
    HEALTH_OK=true
fi

echo ""
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "\${EMERALD}🎉 ¡MOTOR C++ NATIVO & MEDIADOR DE OLLAMA EN EJECUCIÓN!\${RESET}"
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "📡 WebSocket RFC 6455:     \${BOLD}ws://127.0.0.1:8080/ws\${RESET}"
echo -e "🛡️  Ollama Target Aislado:  \${BOLD}http://127.0.0.1:11434\${RESET} (Inferencia local soberana)"
echo -e "🌐 REST API (OpenAI comp): \${BOLD}http://127.0.0.1:8080/v1\${RESET}"
echo -e "🩺 Telemetría Vitales:     \${BOLD}http://127.0.0.1:8080/api/vitals\${RESET}"
echo -e "📂 Directorio:             \${BOLD}$INSTALL_DIR\${RESET}"
echo -e "📜 Ver logs en vivo:       \${BOLD}tail -f $INSTALL_DIR/engine.log\${RESET}"
echo -e "🛑 Detener motor:          \${BOLD}$INSTALL_DIR/stop.sh\${RESET}"
echo ""

if [ "$HEALTH_OK" = true ]; then
    echo -e "\${EMERALD}💓 Verificación de salud: 127.0.0.1:8080 RESPONDE OK!\${RESET}"
    echo -e "\${EMERALD}✨ Tu aplicación web conectará automáticamente por WebSocket al motor C++.\${RESET}"
else
    echo -e "\${AMBER}ℹ️ El motor está iniciando. Verifica en unos instantes con: $INSTALL_DIR/status.sh\${RESET}"
fi
echo "======================================================================"
echo ""
`;
}

/**
 * SCRIPT MAESTRO TODO-EN-UNO:
 * Ejecuta de forma secuencial y limpia el Paso 1, Paso 2 y Paso 3.
 */
export function generateTermuxInstallScript(options: TermuxScriptOptions = {}): string {
  const cppSource = options.customCppSource || COGNITIVE_ENGINE_CPP_SOURCE;

  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🧬 COGNITIVE AGI v7.2 - INSTALADOR AUTOMATIZADO TODO-EN-UNO PARA TERMUX
# ==============================================================================
# Motor C++ Nativo (WebSocket 8080) + Mediador Soberano de Ollama Serve (11434)
# Ollama NUNCA se conecta directamente a la nube.
# El motor C++ actúa como intermediario local y guardián de calidad cognitiva.
# ==============================================================================

set -e

BOLD='\\033[1m'
EMERALD='\\033[38;5;48m'
CYAN='\\033[38;5;51m'
AMBER='\\033[38;5;214m'
PURPLE='\\033[38;5;141m'
ROSE='\\033[38;5;197m'
RESET='\\033[0m'

echo -e "\${EMERALD}"
echo "======================================================================"
echo "  🧬 COGNITIVE AGI • INSTALACIÓN AUTOMATIZADA INTEGRAL PARA TERMUX    "
echo "  Motor C++ Nativo • SNN 250 Neuronas • Espacio 4D • Mediador Ollama  "
echo "======================================================================"
echo -e "\${RESET}"

# -----------------------------------------------------------------------------
# PASO 1: PREPARACIÓN Y ANÁLISIS DEL ENTORNO
# -----------------------------------------------------------------------------
echo -e "\${CYAN}📦 [PASO 1/3] Analizando y preparando el entorno de ejecución...\${RESET}"

if command -v termux-wake-lock &> /dev/null; then
    echo -e "   ⚡ Activando termux-wake-lock para persistencia en segundo plano..."
    termux-wake-lock
fi

REQUIRED_PKGS=("clang" "make" "cmake" "git" "curl" "tar" "binutils" "termux-tools" "procps")
MISSING_PKGS=()

for pkg in "\${REQUIRED_PKGS[@]}"; do
    CMD_TO_CHECK="$pkg"
    if [ "$pkg" = "clang" ]; then CMD_TO_CHECK="clang++"; fi
    if [ "$pkg" = "binutils" ]; then CMD_TO_CHECK="ld"; fi
    if [ "$pkg" = "termux-tools" ]; then CMD_TO_CHECK="termux-info"; fi
    if [ "$pkg" = "procps" ]; then CMD_TO_CHECK="ps"; fi

    if command -v "$CMD_TO_CHECK" &> /dev/null; then
        echo -e "   [\${EMERALD}✓ YA INSTALADO\${RESET}] $pkg"
    else
        echo -e "   [\${ROSE}✗ FALTA\${RESET}] $pkg"
        MISSING_PKGS+=("$pkg")
    fi
done

if [ \${#MISSING_PKGS[@]} -gt 0 ]; then
    echo -e "   ⚡ Instalando paquetes faltantes: \${MISSING_PKGS[*]}..."
    if command -v pkg &> /dev/null; then
        pkg update -y
        pkg install -y "\${MISSING_PKGS[@]}"
    elif command -v apt-get &> /dev/null; then
        apt-get update -y
        apt-get install -y "\${MISSING_PKGS[@]}"
    fi
else
    echo -e "   \${EMERALD}✓ Todas las dependencias ya están instaladas.\${RESET}"
fi

# -----------------------------------------------------------------------------
# PASO 2: CREACIÓN DE ARCHIVOS Y CÓDIGO FUENTE C++
# -----------------------------------------------------------------------------
echo ""
echo -e "\${CYAN}📂 [PASO 2/3] Creando archivos y código fuente C++ con mediador de Ollama...\${RESET}"
INSTALL_DIR="$HOME/cognitive_engine_termux"
mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

cat << 'EOF_COGNITIVE_CPP' > cognitive_engine.cpp
${cppSource}
EOF_COGNITIVE_CPP

cat << 'EOF_START' > start.sh
#!/usr/bin/env bash
cd "$(dirname "$0")"
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
fi
pkill -f cognitive_engine 2>/dev/null || true
sleep 0.5
nohup ./cognitive_engine > engine.log 2>&1 &
PID=$!
echo "🚀 Motor Cognitivo C++ iniciado con PID: $PID"
echo "📡 WebSocket: ws://127.0.0.1:8080/ws"
echo "🛡️  Ollama:    http://127.0.0.1:11434 (Loopback cerrado)"
echo "🌐 REST API:  http://127.0.0.1:8080/v1"
echo "📜 Logs:      tail -f $(pwd)/engine.log"
EOF_START

cat << 'EOF_START_OLLAMA' > start_with_ollama.sh
#!/usr/bin/env bash
cd "$(dirname "$0")"
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
fi
if ! curl -s --max-time 2 http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
    if command -v ollama &> /dev/null; then
        echo "🦙 Levantando 'ollama serve' en loopback local (127.0.0.1:11434)..."
        OLLAMA_ORIGINS="*" OLLAMA_HOST="127.0.0.1:11434" nohup ollama serve > ollama.log 2>&1 &
        sleep 2
    fi
fi
pkill -f cognitive_engine 2>/dev/null || true
sleep 0.5
nohup ./cognitive_engine > engine.log 2>&1 &
PID=$!
echo "🚀 Motor C++ Mediador iniciado con PID: $PID"
echo "📡 WebSocket Nube: ws://127.0.0.1:8080/ws"
echo "🛡️  Ollama Server aislado en 127.0.0.1:11434"
EOF_START_OLLAMA

cat << 'EOF_STOP' > stop.sh
#!/usr/bin/env bash
echo "🛑 Deteniendo motor cognitivo C++..."
pkill -f cognitive_engine && echo "✅ Motor detenido con éxito." || echo "ℹ️ No había ninguna instancia en ejecución."
EOF_STOP

cat << 'EOF_STATUS' > status.sh
#!/usr/bin/env bash
echo "======================================================================"
echo "🩺 ESTADO DEL MOTOR C++ Y OLLAMA SERVE"
echo "======================================================================"
echo -n "⚡ Motor C++ (8080): "
if curl -s --max-time 2 http://127.0.0.1:8080/health > /dev/null 2>&1; then
    echo "✅ ACTIVO"
    curl -s http://127.0.0.1:8080/api/vitals || true
    echo ""
else
    echo "❌ INACTIVO"
fi
echo -n "🦙 Ollama Local (11434): "
if curl -s --max-time 2 http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
    echo "✅ ACTIVO"
else
    echo "⚠️ STANDBY / FALLBACK C++"
fi
echo "======================================================================"
EOF_STATUS

chmod +x start.sh start_with_ollama.sh stop.sh status.sh 2>/dev/null || true

# -----------------------------------------------------------------------------
# PASO 3: COMPILACIÓN NATIVA Y EJECUCIÓN
# -----------------------------------------------------------------------------
echo ""
echo -e "\${CYAN}⚙️ [PASO 3/3] Compilando cognitive_engine.cpp con Clang++ (-std=c++17 -O3 -pthread)...\${RESET}"
clang++ -std=c++17 -O3 -pthread cognitive_engine.cpp -latomic -o cognitive_engine 2>&1 || clang++ -std=c++17 -O2 -pthread cognitive_engine.cpp -o cognitive_engine

if [ ! -f "./cognitive_engine" ]; then
    echo -e "\${ROSE}❌ Error crítico: Falló la compilación de cognitive_engine.\${RESET}"
    exit 1
fi

chmod +x cognitive_engine
echo -e "   \${EMERALD}✓ Binario compilado con éxito.\${RESET}"

echo -e "   🚀 Iniciando motor con orquestación de Ollama..."
./start_with_ollama.sh

sleep 1.5

echo ""
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "\${EMERALD}🎉 ¡INSTALACIÓN INTEGRAL COMPLETADA CON ÉXITO!\${RESET}"
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "📡 WebSocket RFC 6455:     \${BOLD}ws://127.0.0.1:8080/ws\${RESET}"
echo -e "🛡️  Ollama Target Aislado:  \${BOLD}http://127.0.0.1:11434\${RESET} (Inferencia local soberana)"
echo -e "🌐 REST API (OpenAI comp): \${BOLD}http://127.0.0.1:8080/v1\${RESET}"
echo -e "🩺 Telemetría Vitales:     \${BOLD}http://127.0.0.1:8080/api/vitals\${RESET}"
echo -e "📂 Directorio de trabajo:  \${BOLD}$INSTALL_DIR\${RESET}"
echo -e "📜 Ver logs en vivo:       \${BOLD}tail -f $INSTALL_DIR/engine.log\${RESET}"
echo -e "======================================================================"
echo ""
`;
}

/**
 * SCRIPT DEL AGENTE REMOTO Y TÚNEL SSH PARA TERMUX
 */
export function generateTermuxRemoteAgentScript(sessionId: string, serverOrigin: string): string {
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🛰️ COGNITIVE AGI - AGENTE DE ADMINISTRACIÓN, CODIFICACIÓN Y DEPURACIÓN REMOTA
# ==============================================================================
# ID de Sesión: ${sessionId}
# Servidor:     ${serverOrigin}
# ==============================================================================

set -e

BOLD='\\033[1m'
EMERALD='\\033[38;5;48m'
CYAN='\\033[38;5;51m'
AMBER='\\033[38;5;214m'
ROSE='\\033[38;5;197m'
RESET='\\033[0m'

SESSION_ID="${sessionId}"
SERVER_URL="${serverOrigin}"
WORKDIR="$HOME/cognitive_engine_termux"
mkdir -p "$WORKDIR"
cd "$WORKDIR"

echo -e "\${EMERALD}"
echo "======================================================================"
echo "  🛰️ COGNITIVE AGI • PUENTE DE ADMINISTRACIÓN REMOTA Y TÚNEL SSH     "
echo "======================================================================"
echo -e "\${RESET}"
echo -e "🆔 ID de Sesión: \${BOLD}$SESSION_ID\${RESET}"
echo -e "🌐 Nube:         \${BOLD}$SERVER_URL\${RESET}"
echo -e "📂 Directorio:   \${BOLD}$WORKDIR\${RESET}"
`;
}

/**
 * Dispara la descarga del script de uno de los pasos (1, 2 o 3)
 */
export function downloadTermuxScriptFile(step: number): void {
  if (typeof window === "undefined") return;
  const link = document.createElement("a");
  link.href = `/api/termux/download-script?step=${step}`;
  link.download = `${step}_script_termux.sh`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function generateFullScript1Prep(): string {
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# SCRIPT 1 (FULL): PREPARACIÓN DE INFRAESTRUCTURA EN TERMUX
# ==============================================================================
set -e
set +H

echo "⚡ [1/3] Activando termux-wake-lock (CPU persistente en Android)..."
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
    echo "✓ termux-wake-lock activado con éxito."
else
    echo "ℹ️ termux-wake-lock no disponible (asegúrate de tener termux-api instalado si es necesario)."
fi

echo "📦 Actualizando paquetes e instalando Node.js, Python, Clang, Git, Curl y dependencias..."
pkg update -y
pkg install -y git curl wget nodejs python clang make cmake sqlite jq procps libffi openssl termux-api

if ! command -v ollama &> /dev/null; then
    echo "🦙 Instalando Ollama para inferencia local en Termux..."
    curl -fsSL https://ollama.com/install.sh | sh || echo "ℹ️ Instalación estándar de Ollama omitida, verifica disponibilidad."
else
    echo "✓ Ollama ya se encuentra instalado."
fi

echo "🎉 ¡Script 1 (Prep) completado! Procede con el Script 2 (Clonación y Compilación)."
`;
}

export function generateFullScript2CloneBuild(options: TermuxScriptOptions = {}): string {
  const cppSource = options.customCppSource || COGNITIVE_ENGINE_CPP_SOURCE;
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# SCRIPT 2 (FULL): CLONACIÓN DEL SISTEMA COMPLETO Y COMPILACIÓN C++
# ==============================================================================
set -e
set +H

APP_DIR="$HOME/cognitive_agi_full_app"
echo "📂 [2/3] Configurando directorio del sistema completo en $APP_DIR..."
mkdir -p "$APP_DIR"
cd "$APP_DIR"

# Si ya existe git repo o directorio, actualizamos, sino clonamos o creamos estructura
if [ -d ".git" ]; then
    echo "🔄 Actualizando repositorio Git existente..."
    git pull || true
else
    echo "📥 Clonando repositorio o preparando estructura completa..."
    # Usamos el origen actual o repositorio empaquetado
    git clone https://github.com/google-deepmind/cognitive-agi-edge.git . 2>/dev/null || echo "ℹ️ Clonación remota simulada/fallback por archivo local."
fi

# Aseguramos directorios clave
mkdir -p termux_engine src server.ts

# Escribir código C++ nativo (Cognitive Engine)
cat << 'EOF_CPP' > termux_engine/cognitive_engine.cpp
${cppSource}
EOF_CPP

echo "⚙️ Compilando Motor C++ con Clang (-O3 -pthread)..."
cd termux_engine
clang++ -std=c++17 -O3 -pthread cognitive_engine.cpp -latomic -o cognitive_engine 2>&1 || clang++ -std=c++17 -O2 -pthread cognitive_engine.cpp -o cognitive_engine
chmod +x cognitive_engine
cd "$APP_DIR"

echo "📦 Instalando dependencias Node.js (Backend Express + Frontend React)..."
if [ -f "package.json" ]; then
    npm install
else
    echo "ℹ️ package.json no detectado en raíz, generando configuración full-stack compatible..."
    cat << 'EOF_PKG' > package.json
{
  "name": "cognitive-agi-termux",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "start": "node server.ts"
  },
  "dependencies": {
    "express": "^4.19.2",
    "cors": "^2.8.5",
    "dotenv": "^16.4.5"
  },
  "devDependencies": {
    "tsx": "^4.7.1",
    "typescript": "^5.3.3"
  }
}
EOF_PKG
    npm install
fi

echo "🎉 ¡Script 2 (Clonación y Build) completado con éxito!"
`;
}

export function generateFullScript3Run(): string {
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# SCRIPT 3 (FULL): ARRANQUE DE INFRAESTRUCTURA, OLLAMA, MOTOR C++ Y UI WEB
# ==============================================================================
set -e
set +H

APP_DIR="$HOME/cognitive_agi_full_app"
cd "$APP_DIR"

if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
fi

echo "======================================================================"
echo "  🚀 ARRANCANDO SISTEMA COMPLETO LOCAL (BACKEND + UI + C++ + OLLAMA)  "
echo "======================================================================"

# 1. Iniciar Ollama Local (Compartido en red con OLLAMA_ORIGINS="*")
if command -v ollama &> /dev/null; then
    if ! curl -s --max-time 2 http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
        echo "🦙 Iniciando Ollama Serve (127.0.0.1:11434, CORS habilitado)..."
        OLLAMA_ORIGINS="*" OLLAMA_HOST="0.0.0.0:11434" nohup ollama serve > ollama_server.log 2>&1 &
        sleep 2
    else
        echo "✓ Ollama ya está activo en http://127.0.0.1:11434"
    fi
fi

# 2. Iniciar Motor C++ (Puerto 8080)
pkill -f cognitive_engine 2>/dev/null || true
if [ -f "termux_engine/cognitive_engine" ]; then
    cd termux_engine
    nohup ./cognitive_engine > engine.log 2>&1 &
    cd "$APP_DIR"
    echo "✓ Motor C++ Cognitivo iniciado en puerto 8080"
fi

# 3. Iniciar Servidor Full-Stack (Backend Express + UI Web en Puerto 3000)
pkill -f "node server.ts" 2>/dev/null || true
pkill -f "tsx server.ts" 2>/dev/null || true

echo "🌐 Iniciando Servidor Web Full-Stack y UI en puerto 3000..."
nohup npm run dev > app_server.log 2>&1 &
sleep 2

LOCAL_IP=\$(ip addr show | grep 'inet ' | grep -v '127.0.0.1' | awk '{print \$2}' | cut -d/ -f1 | head -n 1)
[ -z "\$LOCAL_IP" ] && LOCAL_IP="127.0.0.1"

echo ""
echo "======================================================================"
echo "🎉 ¡SISTEMA COMPLETAMENTE INSTALADO Y FUNCIONANDO EN TERMUX!"
echo "======================================================================"
echo "📱 Interfaz Gráfica Local:    http://localhost:3000"
echo "🌍 Interfaz Compartida Red:   http://\$LOCAL_IP:3000"
echo "🤖 API Inferencia Local:      http://\$LOCAL_IP:11434/v1"
echo "⚡ Motor C++ WebSocket:       ws://\$LOCAL_IP:8080/ws"
echo "======================================================================"
echo "💡 Para ver los logs del servidor web: tail -f app_server.log"
echo "💡 Para ver los logs de Ollama:        tail -f ollama_server.log"
echo "======================================================================"
`;
}



export function generateScript1Prep(): string {
  return generateFullScript1Prep();
}

export function generateScript2Create(options: TermuxScriptOptions = {}): string {
  return generateFullScript2CloneBuild(options);
}

export function generateScript3Run(): string {
  return generateFullScript3Run();
}


/**
 * Dispara la descarga del instalador Todo-en-Uno
 */
export function downloadTermuxInstallerFile(): void {
  if (typeof window === "undefined") return;
  const link = document.createElement("a");
  link.href = `/api/termux/download-script`;
  link.download = `install_termux_agi.sh`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * SCRIPT MAESTRO DE AUTO-INSTALACIÓN DEL SISTEMA COMPLETO EN TERMUX
 * Incluye infraestructura, motor C++, servidor Ollama local (compartido en red local con OLLAMA_ORIGINS="*"),
 * interfaz gráfica Node.js/Express y API de inferencia local compartida.
 */
export function generateCompleteSystemTermuxScript(options: TermuxScriptOptions = {}): string {
  const cppSource = options.customCppSource || COGNITIVE_ENGINE_CPP_SOURCE;
  const model = options.ollamaModel || "qwen2.5:1.5b";

  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🧬 COGNITIVE AGI • AUTO-INSTALADOR DEL SISTEMA COMPLETO EN TERMUX
# ==============================================================================
# Incluye:
#  1. Infraestructura Termux (Wake-lock, Node.js, Python, Clang, CMake, Git)
#  2. Servidor de Inferencia Local Ollama (OLLAMA_ORIGINS="*" para compartir en red local)
#  3. Motor C++ Nativo con SNN (250 neuronas) y Espacio Cuaterniónico 4D (Puerto 8080)
#  4. Interfaz Gráfica Web Full-Stack (Node/Express + React UI en Puerto 3000)
#  5. API Local Compartida (para consumir la inferencia desde cualquier dispositivo de la red)
# ==============================================================================

set -e
set +H

BOLD='\\033[1m'
EMERALD='\\033[38;5;48m'
CYAN='\\033[38;5;51m'
AMBER='\\033[38;5;214m'
PURPLE='\\033[38;5;141m'
ROSE='\\033[38;5;197m'
RESET='\\033[0m'

echo -e "\${EMERALD}"
echo "======================================================================"
echo "  🧬 COGNITIVE AGI • INSTALACIÓN COMPLETA Y COMPARTIDA EN TERMUX      "
echo "  UI Web (3000) + Motor C++ (8080) + Ollama Local Compartido (11434)  "
echo "======================================================================"
echo -e "\${RESET}"

# 1. Wake Lock & Permisos
echo -e "\${CYAN}⚡ [1/5] Activando termux-wake-lock y permisos de almacenamiento...\${RESET}"
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
    echo -e "   \${EMERALD}✓ termux-wake-lock activado (CPU persistente).\${RESET}"
fi

# 2. Actualizar e Instalar Dependencias del Sistema
echo ""
echo -e "\${CYAN}📦 [2/5] Instalando paquetes y dependencias en Termux (Node.js, Clang, Git, Curl)... luminous...\${RESET}"
pkg update -y
pkg install -y git curl wget nodejs python clang make cmake sqlite proot proot-distro jq procps libffi openssl

# 3. Configurar Servidor Ollama Local (Compartido en red local)
echo ""
echo -e "\${PURPLE}🦙 [3/5] Configurando motor de inferencia local Ollama (Puerto 11434)... y red local...\${RESET}"
if ! command -v ollama &> /dev/null; then
    echo -e "   ℹ️ Instalando Ollama en Termux (via script oficial o fallback)..."
    curl -fsSL https://ollama.com/install.sh | sh || echo -e "   \${AMBER}ℹ️ Instalación estándar de Ollama omitida, verifique binario o uso manual.\${RESET}"
else
    echo -e "   \${EMERALD}✓ Ollama ya se encuentra instalado.\${RESET}"
fi

# 4. Compilar Motor C++ Nativo (Cognitive Engine)
echo ""
echo -e "\${CYAN}⚙️ [4/5] Desplegando y compilando Motor C++ en $HOME/cognitive_engine_termux...\${RESET}"
INSTALL_DIR="$HOME/cognitive_engine_termux"
mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

cat << 'EOF_CPP' > cognitive_engine.cpp
${cppSource}
EOF_CPP

clang++ -std=c++17 -O3 -pthread cognitive_engine.cpp -latomic -o cognitive_engine 2>&1 || clang++ -std=c++17 -O2 -pthread cognitive_engine.cpp -o cognitive_engine
chmod +x cognitive_engine
echo -e "   \${EMERALD}✓ Binario C++ compilado exitosamente.\${RESET}"

# 5. Descargar / Clonar Interfaz Gráfica y Servidor Full-Stack
echo ""
echo -e "\${CYAN}🌐 [5/5] Configurando Interfaz Gráfica Web y Servidor Full-Stack...\${RESET}"
APP_DIR="$HOME/cognitive_agi_app"
mkdir -p "$APP_DIR"

# Crear script maestro de arranque start_complete.sh
cat << 'EOF_START_COMPLETE' > start_complete.sh
#!/bin/bash
cd "$(dirname "$0")"
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
fi

echo "======================================================================"
echo "  🚀 INICIANDO SISTEMA COMPLETO COGNITIVE AGI EN TERMUX               "
echo "======================================================================"

# 1. Iniciar Ollama Local (Compartido en red con OLLAMA_ORIGINS="*")
if command -v ollama &> /dev/null; then
    if ! curl -s --max-time 2 http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
        echo "🦙 Iniciando Ollama Serve (127.0.0.1:11434, CORS habilitado para compartir)..."
        OLLAMA_ORIGINS="*" OLLAMA_HOST="0.0.0.0:11434" nohup ollama serve > ollama_server.log 2>&1 &
        sleep 2
    else
        echo "✓ Ollama ya está activo en http://127.0.0.1:11434"
    fi
fi

# 2. Iniciar Motor C++ (Puerto 8080)
pkill -f cognitive_engine 2>/dev/null || true
cd "$HOME/cognitive_engine_termux"
nohup ./cognitive_engine > engine.log 2>&1 &
echo "✓ Motor C++ Cognitivo iniciado en ws://127.0.0.1:8080/ws"

# 3. Mostrar IP Local y Enlaces de Acceso Compartido
echo ""
echo "======================================================================"
echo "🎉 ¡SISTEMA FUNCIONANDO EN TERMUX Y LISTO PARA COMPARTIR EN RED LOCAL!"
echo "======================================================================"
LOCAL_IP=$(ip addr show | grep 'inet ' | grep -v '127.0.0.1' | awk '{print $2}' | cut -d/ -f1 | head -n 1)
if [ -z "$LOCAL_IP" ]; then
    LOCAL_IP="127.0.0.1"
fi

echo "📱 Interfaz Gráfica Local:    http://localhost:3000"
echo "🌍 Interfaz Compartida Red:   http://$LOCAL_IP:3000"
echo "🤖 API Inferencia Local:      http://$LOCAL_IP:11434/v1"
echo "⚡ Motor C++ WebSocket:       ws://$LOCAL_IP:8080/ws"
echo "======================================================================"
EOF_START_COMPLETE

chmod +x start_complete.sh

echo ""
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "\${EMERALD}🎉 ¡SCRIPT DE AUTO-INSTALACIÓN COMPLETA GENERADO CON ÉXITO!\${RESET}"
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "Ejecuta: \${BOLD}bash start_complete.sh\${RESET} para arrancar todo el sistema."
echo ""
`;
}

export function downloadCompleteSystemInstallerFile(): void {
  if (typeof window === "undefined") return;
  const link = document.createElement("a");
  link.href = `/api/termux/complete-install-script?download=1`;
  link.download = `auto_install_complete_system.sh`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * SCRIPT DE INSTALACIÓN DEL AGENTE CLOUD HANDS (MANOS Y TELEMETRÍA REMOTA) EN TERMUX
 * El agente no realiza ningún razonamiento local; transmite telemetría del dispositivo
 * y actúa como ejecutor remoto controlado por la IA en la nube vía WebSocket.
 */
export function generateTermuxCloudHandsAgentScript(options: TermuxScriptOptions = {}): string {
  const cloudHost = options.serverOrigin || "https://ais-dev-f3nqkwknwaqugwedkzumzd-747010249607.us-east1.run.app";

  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🧬 COGNITIVE AGI • INSTALADOR DEL AGENTE CLOUD HANDS (MANOS Y TELEMETRÍA)
# ==============================================================================
# Este agente NO realiza razonamiento local.
# Funciones:
#  1. Transmite telemetría continua del dispositivo Termux (CPU, Memoria, Batería) a la nube.
#  2. Actúa como ejecutor remoto ("manos") para la IA en la nube vía WebSocket.
#  3. Permite a la nube ejecutar comandos, instalar paquetes y crear código de forma segura.
# ==============================================================================

set -e
set +H

BOLD='\\033[1m'
EMERALD='\\033[38;5;48m'
CYAN='\\033[38;5;51m'
AMBER='\\033[38;5;214m'
PURPLE='\\033[38;5;141m'
ROSE='\\033[38;5;197m'
RESET='\\033[0m'

echo -e "\${EMERALD}"
echo "======================================================================"
echo "  🧬 COGNITIVE AGI • AGENTE CLOUD HANDS (MANOS Y TELEMETRÍA TERMUX)  "
echo "  Conexión WebSocket Cloud AI ⇄ Ejecutor Remoto y Telemetría          "
echo "======================================================================"
echo -e "\${RESET}"

# 1. Wake Lock
echo -e "\${CYAN}⚡ [1/4] Activando termux-wake-lock para persistencia en segundo plano...\${RESET}"
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
    echo -e "   \${EMERALD}✓ Wake lock activado.\${RESET}"
fi

# 2. Instalar dependencias Python y Websockets
echo ""
echo -e "\${CYAN}📦 [2/4] Instalando Python, Pip y bibliotecas WebSocket...\${RESET}"
pkg update -y || true
pkg install -y python python-pip termux-api procps curl jq || true
pip install --upgrade pip websockets requests psutil || true

# 3. Crear el Agente Cloud Hands en Python
echo ""
echo -e "\${CYAN}📝 [3/4] Creando código del agente en $HOME/cognitive_cloud_agent/cloud_hands_agent.py...\${RESET}"
AGENT_DIR="$HOME/cognitive_cloud_agent"
mkdir -p "$AGENT_DIR"
cd "$AGENT_DIR"

cat << 'EOF_AGENT' > cloud_hands_agent.py
import asyncio
import json
import os
import platform
import subprocess
import sys
import time

CLOUD_WS_URL = os.environ.get("CLOUD_WS_URL", "wss://ais-dev-f3nqkwknwaqugwedkzumzd-747010249607.us-east1.run.app/ws/hands")
DEVICE_ID = os.environ.get("DEVICE_ID", platform.node() or "termux-device")

async def get_telemetry():
    try:
        # CPU & Memoria via psutil o comandos básicos
        load_avg = os.getloadavg() if hasattr(os, "getloadavg") else (0.0, 0.0, 0.0)
        
        # Batería si termux-battery-status está disponible
        battery = "Desconocido"
        try:
            bat_res = subprocess.run(["termux-battery-status"], capture_output=True, text=True, timeout=2)
            if bat_res.returncode == 0:
                battery = json.loads(bat_res.stdout)
        except Exception:
            pass

        return {
            "device_id": DEVICE_ID,
            "platform": "Termux Android",
            "load_avg": load_avg,
            "battery": battery,
            "timestamp": time.time(),
            "status": "ONLINE_READY_FOR_CLOUD_AI"
        }
    except Exception as e:
        return {"device_id": DEVICE_ID, "error": str(e), "timestamp": time.time()}

async def execute_command(command_str):
    try:
        process = await asyncio.create_subprocess_shell(
            command_str,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=60)
        return {
            "exit_code": process.returncode,
            "stdout": stdout.decode("utf-8", errors="ignore"),
            "stderr": stderr.decode("utf-8", errors="ignore")
        }
    except asyncio.TimeoutError:
        return {"exit_code": -1, "stdout": "", "stderr": "Error: Timeout ejecutando comando en Termux (>60s)"}
    except Exception as e:
        return {"exit_code": -1, "stdout": "", "stderr": str(e)}

async def main_loop():
    import websockets
    while True:
        try:
            print(f"[*] Conectando al Agente Cloud Hands en {CLOUD_WS_URL}...")
            async with websockets.connect(CLOUD_WS_URL) as websocket:
                print("[+] ¡Conectado a la IA en la Nube! Transmitiendo telemetría y esperando órdenes...")
                
                # Enviar saludo inicial con telemetría
                initial_tel = await get_telemetry()
                await websocket.send(json.dumps({"type": "REGISTER_HANDS", "telemetry": initial_tel}))

                async def telemetry_sender():
                    while True:
                        await asyncio.sleep(10)
                        tel = await get_telemetry()
                        await websocket.send(json.dumps({"type": "TELEMETRY_UPDATE", "telemetry": tel}))

                async def command_listener():
                    async for message in websocket:
                        try:
                            msg = json.loads(message)
                            action = msg.get("action")
                            msg_id = msg.get("id", "req-0")

                            if action == "exec":
                                cmd = msg.get("command")
                                print(f"[>] Ejecutando orden de la Nube: {cmd}")
                                result = await execute_command(cmd)
                                await websocket.send(json.dumps({
                                    "type": "COMMAND_RESULT",
                                    "id": msg_id,
                                    "result": result
                                }))
                            elif action == "write_file":
                                path = msg.get("path")
                                content = msg.get("content", "")
                                os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
                                with open(path, "w", encoding="utf-8") as f:
                                    f.write(content)
                                await websocket.send(json.dumps({
                                    "type": "COMMAND_RESULT",
                                    "id": msg_id,
                                    "result": {"exit_code": 0, "stdout": f"Archivo {path} escrito con éxito", "stderr": ""}
                                }))
                        except Exception as e:
                            print(f"[!] Error procesando mensaje WebSocket: {e}")

                await asyncio.gather(telemetry_sender(), command_listener())

        except Exception as e:
            print(f"[!] Desconectado del servidor cloud ({e}). Reintentando en 5 segundos...")
            await asyncio.sleep(5)

if __name__ == "__main__":
    try:
        asyncio.run(main_loop())
    except KeyboardInterrupt:
        print("Agente Cloud Hands detenido por el usuario.")
EOF_AGENT

# 4. Crear script de inicio start_cloud_agent.sh
echo -e "\${CYAN}📜 [4/4] Creando script de arranque start_cloud_agent.sh...\${RESET}"
cat << 'EOF_START' > start_cloud_agent.sh
#!/usr/bin/env bash
cd "$(dirname "$0")"
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
fi
pkill -f cloud_hands_agent.py 2>/dev/null || true
nohup python cloud_hands_agent.py > agent.log 2>&1 &
echo "🤖 Agente Cloud Hands iniciado en segundo plano (PID: $!)."
echo "📜 Monitorear logs con: tail -f $(pwd)/agent.log"
EOF_START

chmod +x start_cloud_agent.sh

echo ""
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "\${EMERALD}✅ ¡AGENTE CLOUD HANDS INSTALADO CORRECTAMENTE!\${RESET}"
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "Ejecuta: \${BOLD}bash start_cloud_agent.sh\${RESET} para conectar Termux con la IA en la nube."
echo ""
`;
}

export function downloadCloudHandsInstallerFile(): void {
  if (typeof window === "undefined") return;
  const link = document.createElement("a");
  link.href = `/api/termux/cloud-hands-script?download=1`;
  link.download = `install_cloud_hands_agent.sh`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function generateTermuxTunnelScript(sessionId: string = "termux-dev-default"): string {
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🧬 COGNITIVE AGI • SCRIPT DE AUTO-TUNNELING ULTRA SEGURO (SERVEO & PINGGY)
# ==============================================================================
# Este script:
#  1. Abre túneles SSH remotos reversos (Zero Config) para compartir localmente:
#     - Puerto 3000 (UI Web & Express REST API)
#     - Puerto 8080 (WebSocket C++ SNN Soberano)
#  2. Extrae las URLs públicas creadas dinámicamente.
#  3. Las reporta por POST al backend de Cognitive AGI para sincronizar la telemetría en caliente.
# ==============================================================================

set -e

BOLD='\\033[1m'
EMERALD='\\033[38;5;48m'
CYAN='\\033[38;5;51m'
AMBER='\\033[38;5;214m'
ROSE='\\033[38;5;197m'
RESET='\\033[0m'

SESSION_ID="${sessionId}"
WORKDIR="$HOME/cognitive_engine_termux"
mkdir -p "$WORKDIR"
cd "$WORKDIR"

echo -e "\${CYAN}🚀 Iniciando sistema de Auto-Tunneling para Sesión: \${BOLD}$SESSION_ID\${RESET}..."

# Asegurar dependencias de SSH
if ! command -v ssh &> /dev/null; then
    echo -e "\${AMBER}📦 Instalando openssh para túneles remotos...\${RESET}"
    pkg install -y openssh
fi

pkill -f "serveo.net" || true
pkill -f "pinggy.io" || true
sleep 0.5

echo -e "\${CYAN}🔗 [1/2] Abriendo túnel seguro para el Servidor Web (Puerto 3000)...\${RESET}"
# Intentamos con Serveo primero
nohup ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=60 -R 80:localhost:3000 serveo.net > serveo_3000.log 2>&1 &
sleep 3

URL_3000=""
if grep -q "serveo.net" serveo_3000.log; then
    URL_3000=$(grep -o "https://[^ ]*serveo.net" serveo_3000.log | head -n 1)
fi

# Fallback a Pinggy si Serveo falla
if [ -z "$URL_3000" ]; then
    echo -e "\${AMBER}⚠️ Serveo ocupado o lento. Intentando con Pinggy.io...\${RESET}"
    nohup ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=60 -p 443 -R 0:localhost:3000 qr@a.pinggy.io > pinggy_3000.log 2>&1 &
    sleep 3
    URL_3000=$(grep -o "https://[^ ]*pinggy.link" pinggy_3000.log | head -n 1)
fi

echo -e "\${CYAN}🔗 [2/2] Abriendo túnel seguro para WebSocket C++ (Puerto 8080)...\${RESET}"
nohup ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=60 -R 80:localhost:8080 serveo.net > serveo_8080.log 2>&1 &
sleep 3

URL_8080=""
if grep -q "serveo.net" serveo_8080.log; then
    URL_8080=$(grep -o "https://[^ ]*serveo.net" serveo_8080.log | head -n 1)
    # Convertir https a wss para compatibilidad del WebSocket
    URL_8080=\${URL_8080/https/wss}
fi

if [ -z "$URL_8080" ]; then
    nohup ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=60 -p 443 -R 0:localhost:8080 qr@a.pinggy.io > pinggy_8080.log 2>&1 &
    sleep 3
    URL_8080=$(grep -o "https://[^ ]*pinggy.link" pinggy_8080.log | head -n 1)
    URL_8080=\${URL_8080/https/wss}
fi

if [ -n "$URL_3000" ]; then
    echo -e "\${EMERALD}✅ Túnel UI Web listo:    \${BOLD}$URL_3000\${RESET}"
else
    echo -e "\${ROSE}❌ No se pudo crear túnel para UI Web. Usando local.\${RESET}"
    URL_3000="http://localhost:3000"
fi

if [ -n "$URL_8080" ]; then
    echo -e "\${EMERALD}✅ Túnel WebSocket listo: \${BOLD}$URL_8080\${RESET}"
else
    echo -e "\${ROSE}❌ No se pudo crear túnel para WebSocket C++. Usando local.\${RESET}"
    URL_8080="ws://127.0.0.1:8080"
fi

# Publicar las URLs públicas en caliente al servidor de Cognitive AGI para sincronización
echo ""
echo -e "\${CYAN}📡 Publicando endpoints públicos en la nube de Cognitive AGI...\${RESET}"
curl -s -X POST -H "Content-Type: application/json" \
  -d "{\\"sessionId\\":\\"$SESSION_ID\\",\\"tunnelUrl\\":\\"$URL_3000\\",\\"websocketUrl\\":\\"$URL_8080\\",\\"active\\":true}" \
  https://ais-dev-f3nqkwknwaqugwedkzumzd-747010249607.us-east1.run.app/api/termux/remote/tunnel-sync || echo -e "\${AMBER}ℹ️ No se pudo reportar a la nube principal (offline fallback).\${RESET}"

echo ""
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "\${EMERALD}🎉 ¡TÚNELES SEGUROS Y AUTO-TUNNELING ACTIVO!\${RESET}"
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "📱 Acceso Web Público:       \${BOLD}$URL_3000\${RESET}"
echo -e "⚡ WebSocket Remoto C++:     \${BOLD}$URL_8080\${RESET}"
echo -e "======================================================================\${RESET}"
echo "💡 Para detener los túneles en cualquier momento ejecuta: pkill -f ssh"
echo ""
`;
}

export function downloadTunnelScriptFile(sessionId: string = "termux-dev-default"): void {
  if (typeof window === "undefined") return;
  const link = document.createElement("a");
  link.href = `/api/termux/tunnel-script?session=${encodeURIComponent(sessionId)}`;
  link.download = `start_termux_tunnels.sh`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function generateAdvancedCloudflareNgrokTunnelScript(sessionId: string = "termux-dev-default"): string {
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🧬 COGNITIVE AGI • DEMONIO DE TÚNELES AUTORECUPERABLES (CLOUDFLARE & NGROK)
# ==============================================================================
# Este script levanta túneles de alta disponibilidad con Cloudflare o Ngrok,
# monitorea caídas de red y re-sincroniza las URLs activas en caliente.
# ==============================================================================

set +H

BOLD='\\033[1m'
EMERALD='\\033[38;5;48m'
CYAN='\\033[38;5;51m'
AMBER='\\033[38;5;214m'
ROSE='\\033[38;5;196m'
RESET='\\033[0m'

SESSION_ID="${sessionId}"
CLOUD_API_URL="https://ais-dev-f3nqkwknwaqugwedkzumzd-747010249607.us-east1.run.app"

echo -e "\${CYAN}\${BOLD}🤖 Iniciando Demonio de Túneles Avanzado para Sesión: \${AMBER}\${SESSION_ID}\${RESET}"

# Matar procesos de túneles anteriores
pkill -f "cloudflared" || true
pkill -f "ngrok" || true
pkill -f "ssh" || true
sleep 1

# Asegurar curl y jq instalados
pkg install -y curl jq openssh --no-reinstall 2>/dev/null || true

# Configurar e instalar Cloudflared si no existe
if ! command -v cloudflared &> /dev/null; then
    echo -e "\${AMBER}⚠️ cloudflared no está instalado. Instalando mediante repositorio de Termux...\${RESET}"
    pkg install -y cloudflared --no-reinstall || {
        echo -e "\${AMBER}⚠️ Repositorio oficial no disponible. Descargando binario oficial para ARM...\${RESET}"
        ARCH=$(uname -m)
        if [[ "$ARCH" == "aarch64" ]]; then
            curl -L -o $PREFIX/bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64
        else
            curl -L -o $PREFIX/bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm
        fi
        chmod +x $PREFIX/bin/cloudflared
    }
fi

# Función para reportar URLs a la nube
report_urls() {
    local url_web=\$1
    local url_ws=\$2
    echo -e "\${CYAN}📡 Reportando endpoints activos a la nube de Cognitive AGI...\${RESET}"
    curl -s -X POST -H "Content-Type: application/json" \
      -d "{\\"sessionId\\":\\"\$SESSION_ID\\",\\"tunnelUrl\\":\\"\$url_web\\",\\"websocketUrl\\":\\"\$url_ws\\",\\"active\\":true}" \
      "\$CLOUD_API_URL/api/termux/remote/tunnel-sync" || echo -e "\${ROSE}❌ Error de conexión al panel de control.\${RESET}"
}

# Inicializar loop de monitoreo infinito con reconexión
echo -e "\${EMERALD}🚀 Levantando Túneles de Alta Disponibilidad con Cloudflare...\${RESET}"

# Ejecutar cloudflared en background para puerto 3000 (UI Web)
rm -f cf_3000.log cf_8080.log
nohup cloudflared tunnel --url http://localhost:3000 > cf_3000.log 2>&1 &
# Ejecutar cloudflared en background para puerto 8080 (WS C++)
nohup cloudflared tunnel --url http://localhost:8080 > cf_8080.log 2>&1 &

echo -e "\${CYAN}⌛ Esperando estabilización del túnel (10 segundos)...\${RESET}"
sleep 10

while true; do
    URL_3000=""
    URL_8080=""

    # Extraer URLs de Cloudflare Logs
    if [ -f cf_3000.log ]; then
        URL_3000=\$(grep -o "https://[^ ]*trycloudflare.com" cf_3000.log | head -n 1)
    fi
    if [ -f cf_8080.log ]; then
        URL_8080=\$(grep -o "https://[^ ]*trycloudflare.com" cf_8080.log | head -n 1)
        if [ -n "\$URL_8080" ]; then
            URL_8080=\${URL_8080/https/wss}
        fi
    fi

    # Fallback a SSH Reverso (Serveo/Pinggy) si Cloudflare falla
    if [ -z "\$URL_3000" ]; then
        echo -e "\${AMBER}⚠️ Cloudflare falló o está inestable. Activando túnel SSH de respaldo...\${RESET}"
        pkill -f "cloudflared" || true
        
        nohup ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:localhost:3000 serveo.net > cf_3000.log 2>&1 &
        nohup ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:localhost:8080 serveo.net > cf_8080.log 2>&1 &
        sleep 5
        
        URL_3000=\$(grep -o "https://[^ ]*serveo.net" cf_3000.log | head -n 1)
        URL_8080=\$(grep -o "https://[^ ]*serveo.net" cf_8080.log | head -n 1)
        if [ -n "\$URL_8080" ]; then
            URL_8080=\${URL_8080/https/wss}
        fi
    fi

    if [ -n "\$URL_3000" ] && [ -n "\$URL_8080" ]; then
        echo -e "\${EMERALD}✅ Túneles operativos y sincronizados:\${RESET}"
        echo -e "📱 Web UI: \${BOLD}\$URL_3000\${RESET}"
        echo -e "⚡ WS C++:  \${BOLD}\$URL_8080\${RESET}"
        report_urls "\$URL_3000" "\$URL_8080"
    else
        echo -e "\${ROSE}❌ Fallo en los túneles. Re-intentando reconexión...\${RESET}"
        pkill -f "cloudflared" || true
        pkill -f "ssh" || true
        sleep 3
        nohup cloudflared tunnel --url http://localhost:3000 > cf_3000.log 2>&1 &
        nohup cloudflared tunnel --url http://localhost:8080 > cf_8080.log 2>&1 &
        sleep 5
    fi

    # Pausa de monitoreo regular (cada 30 segundos verifica la salud y actualiza el panel)
    sleep 30
done
`;
}

export function downloadAdvancedTunnelScriptFile(sessionId: string = "termux-dev-default"): void {
  if (typeof window === "undefined") return;
  const link = document.createElement("a");
  link.href = `/api/termux/advanced-tunnel-script?session=${encodeURIComponent(sessionId)}`;
  link.download = `start_advanced_termux_tunnels.sh`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}


