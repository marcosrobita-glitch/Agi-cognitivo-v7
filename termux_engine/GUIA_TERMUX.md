# 🧬 Guía Paso a Paso: Compilación y Ejecución del Motor Cognitivo C++ en Termux (Android)

Esta guía te permite desplegar el **Motor Cognitivo C++** (con Red Neuronal de Impulsos SNN de 250 neuronas LIF, Espacio Cuaterniónico 4D, Signos Vitales Homeostáticos y servidor híbrido **WebSocket / HTTP**) directamente en tu teléfono Android usando **Termux**.

---

## 📋 Requisitos Previos

1. **Tener Termux instalado en Android:**
   - Se recomienda instalar la versión de **F-Droid** o de su repositorio oficial en GitHub (la versión de Google Play está obsoleta y no actualiza repositorios).
2. **Permisos de Almacenamiento (Opcional si deseas mover archivos desde la memoria del móvil):**
   ```bash
   termux-setup-storage
   ```

---

## 🛠️ Paso 1: Instalación de Dependencias (`pkg install`)

Abre Termux y ejecuta los siguientes comandos para actualizar el sistema e instalar el conjunto de herramientas de compilación C++ moderno:

```bash
# 1. Actualizar el gestor de paquetes de Termux
pkg update -y && pkg upgrade -y

# 2. Instalar el compilador Clang/LLVM (proporciona clang++ y c++17), Make y CMake
pkg install -y clang make cmake git termux-tools
```

> **Nota técnica sobre `g++` en Android:**  
> En los entornos Android/Bionic (Termux), el compilador nativo de alto rendimiento oficial es **Clang (`clang++`)**. Es 100% compatible con el estándar C++17, genera binarios optimizados para la arquitectura ARM/ARM64 de tu móvil y gestiona pthreads de forma nativa sin dependencias pesadas.

---

## 📂 Paso 2: Crear el Entorno y Descargar/Copiar los Archivos

Crea un directorio de trabajo en Termux:

```bash
mkdir -p ~/cognitive_engine
cd ~/cognitive_engine
```

Si tienes acceso al script automatizado, puedes ejecutarlo directamente. De lo contrario, asegúrate de tener `cognitive_engine.cpp` y `setup_termux.sh` dentro de esta carpeta.

Para dar permisos de ejecución al script:
```bash
chmod +x setup_termux.sh
```

---

## ⚙️ Paso 3: Compilación del Ejecutable C++

Tienes dos opciones para compilar el motor:

### Opción A: Compilación Rápida en 1 Comando (Recomendada)
```bash
clang++ -std=c++17 -O3 -pthread cognitive_engine.cpp -o cognitive_engine
```
*Explicación de banderas:*
- `-std=c++17`: Habilita características modernas de C++ (estructuras atómicas, cronometría, threading).
- `-O3`: Nivel máximo de optimización para que las 250 neuronas LIF y los cuaterniones 4D corran a máxima velocidad en la CPU del teléfono.
- `-pthread`: Habilita hilos para atender conexiones WebSocket concurrentes y el organismo homeostático sin trabar la terminal.

### Opción B: Mediante CMake
```bash
cmake -B build
cmake --build build --config Release
cp build/cognitive_engine .
```

---

## 🚀 Paso 4: Ejecución y Puesta en Marcha

### En Primer Plano (Para ver logs y signos vitales en vivo):
```bash
# Evita que Android duerma la CPU si apagas la pantalla
termux-wake-lock

# Ejecuta el motor
./cognitive_engine
```

Verás una salida como esta:
```text
=====================================================
🧬 COGNITIVE AGI - MOTOR C++ NATIVO PARA TERMUX / ANDROID
=====================================================
✅ Sistema Cuaterniónico 4D cargado
✅ 250 Neuronas LIF (SNN) activas
✅ Organismo con Homeostasis y Reflejos iniciado
✅ 11 Filtros de Inferencia integrados
🚀 Servidor escuchando en: http://127.0.0.1:8080
🌐 WebSocket activo en:    ws://127.0.0.1:8080/ws
🔗 Compatible con OpenAI:  http://127.0.0.1:8080/v1
=====================================================
```

### En Segundo Plano (Daemon para que siga corriendo en segundo plano):
```bash
nohup ./cognitive_engine > engine.log 2>&1 &
```
*(Para detenerlo en cualquier momento: `killall cognitive_engine`)*.

---

## 🧪 Paso 5: Comprobar el Enlace WebSocket y HTTP

### 1. Probar Conexión WebSocket
Puedes verificar el handshake WebSocket instalando `websocat` o `wscat` en Termux, o bien desde la consola del navegador:

**Desde la consola de Chrome/navegador en tu móvil:**
```javascript
const ws = new WebSocket("ws://127.0.0.1:8080/ws");
ws.onopen = () => {
  console.log("¡Conectado al motor C++!");
  // Enviar una consulta
  ws.send(JSON.stringify({ query: "¿Cuál es tu estado orgánico?" }));
};
ws.onmessage = (e) => console.log("Respuesta C++:", JSON.parse(e.data));
```

### 2. Probar Endpoint HTTP REST (OpenAI Compatible)
En otra sesión de Termux:
```bash
curl -X POST http://127.0.0.1:8080/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Hola AGI"}]}'
```

---

## 📱 Paso 6: Conectar la PWA con tu Motor Termux

1. Abre la **PWA Cognitive AGI** en tu navegador o app instalada en el mismo dispositivo Android.
2. En la barra superior, toca el botón de configuración de **Inferencia**.
3. Selecciona el proveedor **Compatible con OpenAI / Local Termux**.
4. En **URL de Endpoint**, coloca:
   ```text
   http://127.0.0.1:8080/v1
   ```
5. En **Nombre del Modelo**: `cognitive-c-engine`.
6. ¡Listo! Cualquier mensaje enviado desde el chat o la terminal invocará directamente el motor C++ en tu dispositivo local con latencias inferiores a 50 milisegundos.
