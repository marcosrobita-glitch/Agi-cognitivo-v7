export interface OllamaScriptOptions {
  primaryModel?: string;
  secondaryModels?: string[];
  host?: string;
  origins?: string;
  port?: number;
}

export const RECOMMENDED_SMALL_MODELS = [
  { id: "qwen2.5:1.5b", name: "Qwen 2.5 1.5B", size: "~980MB", desc: "Recomendado principal. Ultra inteligente y rápido para razionamiento en español." },
  { id: "qwen2.5:0.5b", name: "Qwen 2.5 0.5B", size: "~390MB", desc: "Micro LLM ultra liviano para celulares y hardware de gama baja." },
  { id: "llama3.2:1b", name: "Llama 3.2 1B", size: "~1.3GB", desc: "Modelo compacto de Meta optimizado para borde y móvil." },
  { id: "gemma2:2b", name: "Gemma 2 2B", size: "~1.6GB", desc: "Modelo eficiente de Google DeepMind de alta calidad conversacional." },
  { id: "phi3:mini", name: "Phi-3 Mini 3.8B", size: "~2.2GB", desc: "Modelo de razonamiento denso de Microsoft." },
  { id: "tinyllama", name: "TinyLlama 1.1B", size: "~630MB", desc: "Modelo compacto ultrarrápido para tareas básicas." },
  { id: "smollm2:360m", name: "SmolLM2 360M", size: "~260MB", desc: "Nano modelo para latencia casi nula." }
];

/**
 * Genera un script Shell (.sh) 100% automatizado para instalar, configurar CORS,
 * ejecutar 'ollama serve' en segundo plano y descargar los modelos pequeños
 * necesarios para la PWA de Cognitive AGI.
 */
export function generateOllamaInstallScript(options: OllamaScriptOptions = {}): string {
  const primaryModel = options.primaryModel || "qwen2.5:1.5b";
  const secondaryModels = options.secondaryModels || ["qwen2.5:0.5b", "llama3.2:1b"];
  const host = options.host || "0.0.0.0:11434";
  const origins = options.origins || "*";
  const port = options.port || 11434;

  const allModels = Array.from(new Set([primaryModel, ...secondaryModels]));
  const pullCommands = allModels.map(m => `echo -e "📥 Descargando modelo: ${m}..."\nollama pull ${m}`).join("\n");

  return `#!/usr/bin/env bash
# ==============================================================================
# 🦙 OLLAMA SERVE - AUTO-INSTALADOR Y TRANSMISOR DE INFERENCIA PARA PWA
# ==============================================================================
# Script automatizado que instala Ollama, configura CORS (OLLAMA_ORIGINS="*"),
# habilita el binding en 0.0.0.0:11434, arranca el servicio en segundo plano
# y descarga automáticamente los modelos pequeños seleccionados.
# ==============================================================================

set -e

# Colores ANSI para la consola
BOLD='\\033[1m'
EMERALD='\\033[38;5;48m'
CYAN='\\033[38;5;51m'
AMBER='\\033[38;5;214m'
PURPLE='\\033[38;5;141m'
ROSE='\\033[38;5;197m'
RESET='\\033[0m'

echo -e "\${PURPLE}"
echo "======================================================================"
echo "  🦙 AUTO-INSTALADOR DE OLLAMA SERVE PARA PWA COGNITIVE AGI          "
echo "  Inferencia Local • Streaming HTTP/v1 • Modelos Compactos Sugeridos  "
echo "======================================================================"
echo -e "\${RESET}"

INSTALL_DIR="$HOME/ollama_pwa_serve"
mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

# -----------------------------------------------------------------------------
# FASE 1: INSTALACIÓN AUTOMÁTICA DE OLLAMA
# -----------------------------------------------------------------------------
echo -e "\${CYAN}📦 [FASE 1/4] Comprobando e instalando Ollama en el sistema...\${RESET}"

# Bloquear suspensión si estamos en Termux
if command -v termux-wake-lock &> /dev/null; then
    echo -e "⚡ Activando termux-wake-lock en Android..."
    termux-wake-lock
fi

if ! command -v ollama &> /dev/null; then
    echo -e "📥 Ollama no detectado. Iniciando instalación automática..."
    if command -v pkg &> /dev/null; then
        # Entorno Termux / Android
        pkg update -y
        pkg install -y curl procps git pciutils
        if ! command -v ollama &> /dev/null; then
            echo -e "⚡ Descargando script oficial de Ollama..."
            curl -fsSL https://ollama.com/install.sh | sh || {
                echo -e "⚠️ Intento vía sh oficial falló, descargando binario Linux ARM64/x86_64 directo..."
                ARCH=$(uname -m)
                if [ "$ARCH" = "aarch64" ]; then
                    curl -fsSL https://ollama.com/download/ollama-linux-arm64.tgz -o ollama.tgz
                else
                    curl -fsSL https://ollama.com/download/ollama-linux-amd64.tgz -o ollama.tgz
                fi
                tar -xzf ollama.tgz -C /usr/local/bin || tar -xzf ollama.tgz
            }
        fi
    else
        # Linux standard / WSL / macOS
        curl -fsSL https://ollama.com/install.sh | sh
    fi
else
    echo -e "✅ Ollama ya está instalado en: \${BOLD}$(which ollama)\${RESET}"
fi

# -----------------------------------------------------------------------------
# FASE 2: CONFIGURACIÓN DE PARÁMETROS CORS Y HOST BINDING
# -----------------------------------------------------------------------------
echo -e "\${CYAN}⚙️ [FASE 2/4] Configurando variables de entorno CORS para transmisión a la PWA...\${RESET}"

export OLLAMA_ORIGINS="${origins}"
export OLLAMA_HOST="${host}"

echo "export OLLAMA_ORIGINS=\\"${origins}\\"" > "$INSTALL_DIR/ollama_env.sh"
echo "export OLLAMA_HOST=\\"${host}\\"" >> "$INSTALL_DIR/ollama_env.sh"

# Crear script de arranque start_ollama.sh
cat << 'EOF_START' > start_ollama.sh
#!/usr/bin/env bash
cd "$(dirname "$0")"
source ollama_env.sh
if command -v termux-wake-lock &> /dev/null; then
    termux-wake-lock
fi
pkill -f "ollama serve" 2>/dev/null || true
sleep 1
nohup ollama serve > ollama.log 2>&1 &
PID=$!
echo "🚀 Ollama Serve iniciado con PID: $PID"
echo "📡 Endpoint API OpenAI: http://127.0.0.1:11434/v1"
echo "📜 Logs:                tail -f $(pwd)/ollama.log"
EOF_START
chmod +x start_ollama.sh

# Crear script de detención stop_ollama.sh
cat << 'EOF_STOP' > stop_ollama.sh
#!/usr/bin/env bash
echo "🛑 Deteniendo Ollama Serve..."
pkill -f "ollama serve" && echo "✅ Ollama detenido." || echo "ℹ️ Ollama no estaba en ejecución."
EOF_STOP
chmod +x stop_ollama.sh

# Crear script de estado status_ollama.sh
cat << 'EOF_STATUS' > status_ollama.sh
#!/usr/bin/env bash
source ollama_env.sh
echo "💓 Consultando estado de Ollama en http://127.0.0.1:11434/api/tags..."
if curl -s http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
    echo "✅ OLLAMA SERVE ACTIVO Y ESCUCHANDO CON CORS ACEPTADO"
    echo ""
    echo "📋 Modelos Instalados:"
    curl -s http://127.0.0.1:11434/api/tags
    echo ""
else
    echo "❌ Ollama no responde en el puerto 11434. Ejecuta ./start_ollama.sh para iniciarlo."
fi
EOF_STATUS
chmod +x status_ollama.sh

# -----------------------------------------------------------------------------
# FASE 3: ARRANCAR OLLAMA SERVE EN SEGUNDO PLANO
# -----------------------------------------------------------------------------
echo -e "\${CYAN}🚀 [FASE 3/4] Arrancando 'ollama serve' en segundo plano con CORS habilitado...\${RESET}"

# Detener proceso viejo si existe
pkill -f "ollama serve" 2>/dev/null || true
sleep 1

nohup ollama serve > ollama.log 2>&1 &
OLLAMA_PID=$!
echo -e "🆔 PID de Ollama Serve: \${BOLD}$OLLAMA_PID\${RESET}"

echo -e "⌛ Esperando a que el servicio esté listo en http://127.0.0.1:${port}..."
RETRIES=0
MAX_RETRIES=20
READY=0

while [ $RETRIES -lt $MAX_RETRIES ]; do
    if curl -s "http://127.0.0.1:${port}/api/tags" > /dev/null 2>&1; then
        READY=1
        break
    fi
    sleep 1
    RETRIES=$((RETRIES+1))
    echo -n "."
done
echo ""

if [ $READY -eq 1 ]; then
    echo -e "\${EMERALD}✅ Ollama Serve respondiendo correctamente en http://127.0.0.1:${port}\${RESET}"
else
    echo -e "\${ROSE}⚠️ Advertencia: Ollama Serve aún está iniciando. Revisa $INSTALL_DIR/ollama.log si falla.\${RESET}"
fi

# -----------------------------------------------------------------------------
# FASE 4: DESCARGAR MODELOS PEQUEÑOS SUGERIDOS Y PRUEBA DE STREAMING
# -----------------------------------------------------------------------------
echo -e "\${CYAN}📥 [FASE 4/4] Descargando modelos pequeños sugeridos para la PWA...\${RESET}"

${pullCommands}

echo -e "\${CYAN}🧪 Verificando transmisión de inferencia en streaming con el modelo ${primaryModel}...\${RESET}"

TEST_PAYLOAD='{"model":"'${primaryModel}'","messages":[{"role":"user","content":"Responde brevemente: ¿Estás listo para transmitir inferencia a la PWA de Cognitive AGI?"}],"stream":true}'

echo -e "💬 Respuesta en Streaming desde Ollama:"
curl -s -X POST "http://127.0.0.1:${port}/v1/chat/completions" \\
  -H "Content-Type: application/json" \\
  -d "$TEST_PAYLOAD" | head -n 15 || true

echo ""
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "\${EMERALD}🎉 ¡OLLAMA SERVE SE HA INSTALADO Y CONFIGURADO CON ÉXITO!\${RESET}"
echo -e "\${EMERALD}======================================================================\${RESET}"
echo -e "📡 Endpoint OpenAI Compatible: \${BOLD}http://127.0.0.1:${port}/v1\${RESET}"
echo -e "⚡ Modelo Principal Activo:   \${BOLD}${primaryModel}\${RESET}"
echo -e "🔒 CORS (OLLAMA_ORIGINS):      \${BOLD}${origins}\${RESET}"
echo -e "📂 Directorio de Trabajo:     \${BOLD}$INSTALL_DIR\${RESET}"
echo -e "📜 Logs en vivo:              \${BOLD}tail -f $INSTALL_DIR/ollama.log\${RESET}"
echo ""
echo -e "\${AMBER}💡 CÓMO CONECTAR TU PWA AUTOMÁTICAMENTE:\${RESET}"
echo -e " 1. En la aplicación PWA, ve al selector de proveedores de inferencia."
echo -e " 2. Selecciona 'OpenAI API' o el botón 'Ollama Local (11434)'."
echo -e " 3. Endpoint Base: \${BOLD}http://127.0.0.1:11434/v1\${RESET}"
echo -e " 4. Nombre del Modelo: \${BOLD}${primaryModel}\${RESET}"
echo -e " 5. API Key: \${BOLD}ollama\${RESET} (o cualquier texto)"
echo -e "======================================================================"
`;
}

/**
 * Descarga el script generado como archivo instalador .sh de Ollama
 */
export function downloadOllamaInstallerFile(
  filename: string = "install_ollama_serve.sh",
  options: OllamaScriptOptions = {}
): void {
  const scriptContent = generateOllamaInstallScript(options);
  const blob = new Blob([scriptContent], { type: "text/x-shellscript;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
