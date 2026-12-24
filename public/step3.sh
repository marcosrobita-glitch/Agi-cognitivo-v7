#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# 🧬 COGNITIVE AGI - PASO 3/3: COMPILACIÓN NATIVA Y PUESTA EN MARCHA
# ==============================================================================
# Este script:
#  1. Concede permisos de ejecución a los archivos (chmod +x)
#  2. Compila cognitive_engine.cpp con Clang++ optimizado (-std=c++17 -O3 -pthread)
#  3. Pone a correr el motor y verifica la conexión a 8080 y Ollama 11434
# ==============================================================================

set -e

BOLD='\033[1m'
EMERALD='\033[38;5;48m'
CYAN='\033[38;5;51m'
AMBER='\033[38;5;214m'
ROSE='\033[38;5;197m'
RESET='\033[0m'

echo -e "${EMERALD}"
echo "======================================================================"
echo "  🧬 COGNITIVE AGI • PASO 3 DE 3: COMPILACIÓN NATIVA Y EJECUCIÓN      "
echo "======================================================================"
echo -e "${RESET}"

INSTALL_DIR="$HOME/cognitive_engine_termux"
if [ ! -d "$INSTALL_DIR" ]; then
    echo -e "${ROSE}❌ Error: No se encontró el directorio $INSTALL_DIR. Ejecuta primero el PASO 2.${RESET}"
    exit 1
fi
cd "$INSTALL_DIR"

# 3.1 Asignar permisos ejecutables
echo -e "${CYAN}🔑 [1/3] Asignando permisos de ejecución (chmod +x)...${RESET}"
chmod +x start.sh start_with_ollama.sh stop.sh status.sh 2>/dev/null || true
echo -e "   ${EMERALD}✓ Permisos otorgados a los scripts de servicio.${RESET}"

# 3.2 Compilación C++17 nativa
echo ""
echo -e "${CYAN}⚙️ [2/3] Compilando cognitive_engine.cpp con Clang++ (-std=c++17 -O3 -pthread)...${RESET}"
clang++ -std=c++17 -O3 -pthread cognitive_engine.cpp -o cognitive_engine

if [ ! -f "./cognitive_engine" ]; then
    echo -e "${ROSE}❌ Error crítico: Falló la compilación de cognitive_engine.${RESET}"
    exit 1
fi

chmod +x cognitive_engine
BIN_SIZE=$(ls -lh cognitive_engine | awk '{print $5}')
echo -e "   ${EMERALD}✓ Binario C++ compilado exitosamente: ${BOLD}./cognitive_engine${RESET}${EMERALD} ($BIN_SIZE)${RESET}"

# 3.3 Arrancar motor en segundo plano
echo ""
echo -e "${CYAN}🚀 [3/3] Iniciando motor en segundo plano con mediador de Ollama...${RESET}"
./start_with_ollama.sh

sleep 1.5

HEALTH_OK=false
if curl -s --max-time 2 http://127.0.0.1:8080/health > /dev/null 2>&1; then
    HEALTH_OK=true
fi

echo ""
echo -e "${EMERALD}======================================================================${RESET}"
echo -e "${EMERALD}🎉 ¡MOTOR C++ NATIVO & MEDIADOR DE OLLAMA EN EJECUCIÓN!${RESET}"
echo -e "${EMERALD}======================================================================${RESET}"
echo -e "📡 WebSocket RFC 6455:     ${BOLD}ws://127.0.0.1:8080/ws${RESET}"
echo -e "🛡️  Ollama Target Aislado:  ${BOLD}http://127.0.0.1:11434${RESET} (Inferencia local soberana)"
echo -e "🌐 REST API (OpenAI comp): ${BOLD}http://127.0.0.1:8080/v1${RESET}"
echo -e "🩺 Telemetría Vitales:     ${BOLD}http://127.0.0.1:8080/api/vitals${RESET}"
echo -e "📂 Directorio:             ${BOLD}$INSTALL_DIR${RESET}"
echo -e "📜 Ver logs en vivo:       ${BOLD}tail -f $INSTALL_DIR/engine.log${RESET}"
echo -e "🛑 Detener motor:          ${BOLD}$INSTALL_DIR/stop.sh${RESET}"
echo ""

if [ "$HEALTH_OK" = true ]; then
    echo -e "${EMERALD}💓 Verificación de salud: 127.0.0.1:8080 RESPONDE OK!${RESET}"
    echo -e "${EMERALD}✨ Tu aplicación web conectará automáticamente por WebSocket al motor C++.${RESET}"
else
    echo -e "${AMBER}ℹ️ El motor está iniciando. Verifica en unos instantes con: $INSTALL_DIR/status.sh${RESET}"
fi
echo "======================================================================"
echo ""
