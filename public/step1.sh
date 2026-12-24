#!/data/data/com.termux/files/usr/bin/bash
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

BOLD='\033[1m'
EMERALD='\033[38;5;48m'
CYAN='\033[38;5;51m'
AMBER='\033[38;5;214m'
ROSE='\033[38;5;197m'
PURPLE='\033[38;5;141m'
RESET='\033[0m'

echo -e "${EMERALD}"
echo "======================================================================"
echo "  🧬 COGNITIVE AGI • PASO 1 DE 3: PREPARAR Y AUDITAR ENTORNO TERMUX   "
echo "  Motor C++ Mediador + Ollama Serve Local (127.0.0.1:11434)           "
echo "======================================================================"
echo -e "${RESET}"

# 1.1 Persistencia de CPU (Wake Lock)
echo -e "${CYAN}⚡ [1/4] Verificando bloqueo de suspensión (wake-lock)...${RESET}"
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
    echo -e "   ${EMERALD}✓ termux-wake-lock activado (Android no suspenderá la CPU).${RESET}"
else
    echo -e "   ${AMBER}ℹ termux-wake-lock no disponible, continuando sin bloqueo.${RESET}"
fi

# 1.2 Auditoría de paquetes requeridos para compilación C++
echo ""
echo -e "${CYAN}🔍 [2/4] Auditando herramientas para el Motor C++...${RESET}"

REQUIRED_PKGS=("clang" "make" "cmake" "git" "curl" "tar" "binutils" "termux-tools" "procps")
MISSING_PKGS=()

for pkg in "${REQUIRED_PKGS[@]}"; do
    CMD_TO_CHECK="$pkg"
    if [ "$pkg" = "clang" ]; then CMD_TO_CHECK="clang++"; fi
    if [ "$pkg" = "binutils" ]; then CMD_TO_CHECK="ld"; fi
    if [ "$pkg" = "termux-tools" ]; then CMD_TO_CHECK="termux-info"; fi
    if [ "$pkg" = "procps" ]; then CMD_TO_CHECK="ps"; fi

    if command -v "$CMD_TO_CHECK" &> /dev/null; then
        echo -e "   [${EMERALD}✓ INSTALADO${RESET}] ${BOLD}$pkg${RESET}"
    else
        echo -e "   [${ROSE}✗ FALTA${RESET}] ${BOLD}$pkg${RESET} -> se instalará"
        MISSING_PKGS+=("$pkg")
    fi
done

# 1.3 Instalación de paquetes C++ faltantes
if [ ${#MISSING_PKGS[@]} -gt 0 ]; then
    echo -e "${AMBER}⚡ Instalando ${#MISSING_PKGS[@]} paquete(s): ${BOLD}${MISSING_PKGS[*]}${RESET}..."
    if command -v pkg &> /dev/null; then
        pkg update -y
        pkg install -y "${MISSING_PKGS[@]}"
    elif command -v apt-get &> /dev/null; then
        apt-get update -y
        apt-get install -y "${MISSING_PKGS[@]}"
    fi
    echo -e "   ${EMERALD}✓ Paquetes base instalados correctamente.${RESET}"
else
    echo -e "   ${EMERALD}✓ Todas las herramientas de compilación C++ están listas.${RESET}"
fi

# 1.4 Auditoría de Ollama Serve en 127.0.0.1:11434
echo ""
echo -e "${PURPLE}🦙 [3/4] Auditando servicio Ollama en puerto tradicional 11434...${RESET}"
OLLAMA_INSTALLED=false
OLLAMA_RUNNING=false

if command -v ollama &> /dev/null; then
    OLLAMA_INSTALLED=true
    echo -e "   ${EMERALD}✓ Binario 'ollama' detectado en el sistema.${RESET}"
    if curl -s --max-time 2 http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
        OLLAMA_RUNNING=true
        echo -e "   ${EMERALD}✓ 'ollama serve' ya está respondiendo activamente en http://127.0.0.1:11434${RESET}"
    else
        echo -e "   ${AMBER}ℹ Ollama está instalado pero el servidor no está corriendo aún en 11434.${RESET}"
        echo -e "     (El Paso 2 creará 'start_with_ollama.sh' para arrancarlo en loopback cerrado)."
    fi
else
    echo -e "   ${AMBER}ℹ Ollama aún no está instalado en este dispositivo.${RESET}"
    echo -e "     El motor C++ funcionará con sus 11 filtros y fallback cognitivo nativo,"
    echo -e "     y cuando instales Ollama, el motor C++ lo detectará automáticamente en el puerto 11434."
fi

echo ""
echo -e "${EMERALD}======================================================================${RESET}"
echo -e "${EMERALD}✅ PASO 1 COMPLETADO: Entorno auditado y preparado con éxito.${RESET}"
echo -e "${EMERALD}======================================================================${RESET}"
echo -e "Ahora ejecuta el ${BOLD}PASO 2${RESET} para generar el código C++ mediador y scripts de control."
echo ""
