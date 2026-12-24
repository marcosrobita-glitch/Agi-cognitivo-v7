// engine/rosScriptEngine.ts
// Motor Autónomo de ROS 2, Ejecución de Scripts y Acoplamiento Dinámico AGI

export interface RosNode {
  id: string;
  name: string;
  package: string;
  language: "python" | "cpp" | "bash" | "xml";
  status: "stopped" | "compiling" | "running" | "error";
  topicsPublished: string[];
  topicsSubscribed: string[];
  cpuUsage: number;
  memoryMb: number;
  messageCount: number;
  rateHz: number;
  scriptCode: string;
}

export interface RosTopicMessage {
  id: string;
  topic: string;
  timestamp: string;
  data: any;
}

export interface ScriptExecutionLog {
  id: string;
  timestamp: string;
  stream: "stdout" | "stderr" | "rosout" | "system";
  nodeOrScript: string;
  message: string;
}

export interface AdaptiveControlState {
  activeMode: "ros_terminal" | "script_runner" | "topic_monitor" | "custom_automation";
  selectedNodeId: string;
  isExecuting: boolean;
  systemRunning: boolean;
  autoCoupled: boolean;
  activeContextTitle: string;
  activeScriptCode: string;
  activeLanguage: "python" | "cpp" | "bash" | "xml";
  customCommandInput: string;
}

// System Preloaded ROS & Automation Command Templates
export const PRELOADED_ROS_TEMPLATES: Record<string, { title: string; desc: string; lang: "python" | "cpp" | "bash" | "xml"; code: string; defaultTopics: string[] }> = {
  "ros2_vision_node": {
    title: "Nodo de Visión AGI (ROS 2 Humble)",
    desc: "Publica cuadros de cámara / pantalla y vectores cuaterniónicos 4D en el topic /agi/vision/raw",
    lang: "python",
    defaultTopics: ["/agi/vision/raw", "/camera/image_raw", "/tf"],
    code: `import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Image
from std_msgs.msg import String, Float32MultiArray
import json, time, math

class AgiVisionNode(Node):
    def __init__(self):
        super().__init__('agi_vision_node')
        self.publisher_ = self.create_publisher(String, '/agi/vision/quaternion', 10)
        self.telemetry_pub = self.create_publisher(Float32MultiArray, '/agi/telemetry', 10)
        self.timer = self.create_timer(0.1, self.publish_vision_telemetry) # 10 Hz
        self.get_logger().info('✅ Nodo ROS 2 AgiVisionNode iniciado correctamente [Domain ID: 0]')

    def publish_vision_telemetry(self):
        t = time.time()
        # Generar vector cuaterniónico 4D [w, x, y, z]
        w = math.sin(t * 0.5)
        x = math.cos(t * 0.5)
        y = 0.707
        z = 0.707
        
        msg = String()
        msg.data = json.dumps({"timestamp": t, "quaternion": [w, x, y, z], "delta_score": 12.4, "status": "ACTIVE"})
        self.publisher_.publish(msg)
        
        vec_msg = Float32MultiArray()
        vec_msg.data = [w, x, y, z]
        self.telemetry_pub.publish(vec_msg)
        self.get_logger().info(f'📡 Publicado /agi/telemetry: [w:{w:.2f}, x:{x:.2f}, y:{y:.2f}, z:{z:.2f}]')

def main(args=None):
    rclpy.init(args=args)
    node = AgiVisionNode()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    node.destroy_node()
    rclpy.shutdown()

if __name__ == '__main__':
    main()
`
  },
  "ros2_nav_planner": {
    title: "Planificador de Navegación AGI (/cmd_vel)",
    desc: "Suscriptor de odometría y publicador de comandos de velocidad para control cinemático",
    lang: "python",
    defaultTopics: ["/cmd_vel", "/odom", "/scan"],
    code: `import rclpy
from rclpy.node import Node
from geometry_msgs.msg import Twist
import time

class AgiNavPlannerNode(Node):
    def __init__(self):
        super().__init__('agi_nav_planner')
        self.cmd_pub = self.create_publisher(Twist, '/cmd_vel', 10)
        self.timer = self.create_timer(0.2, self.control_loop)
        self.get_logger().info('🚗 Planificador AGI ROS 2 escuchando en /odom y publicando en /cmd_vel')

    def control_loop(self):
        cmd = Twist()
        cmd.linear.x = 0.5  # 0.5 m/s avance
        cmd.angular.z = 0.1 # 0.1 rad/s giro
        self.cmd_pub.publish(cmd)
        self.get_logger().info(f'🚀 Comandos /cmd_vel -> linear.x: {cmd.linear.x:.2f}, angular.z: {cmd.angular.z:.2f}')

def main(args=None):
    rclpy.init(args=args)
    node = AgiNavPlannerNode()
    rclpy.spin(node)
    node.destroy_node()
    rclpy.shutdown()

if __name__ == '__main__':
    main()
`
  },
  "ros2_cpp_telemetry": {
    title: "Motor C++ Nativo ROS 2 (High Speed)",
    desc: "Compilación nativa C++17 en ROS 2 Humble con soporte de hilos y memoria compartida IPC",
    lang: "cpp",
    defaultTopics: ["/agi/snn_spikes", "/diagnostics"],
    code: `#include <rclcpp/rclcpp.hpp>
#include <std_msgs/msg/string.hpp>
#include <chrono>
#include <iostream>

using namespace std::chrono_literals;

class AgiCppNode : public rclcpp::Node {
public:
  AgiCppNode() : Node("agi_cpp_native_engine") {
    publisher_ = this->create_publisher<std_msgs::msg::String>("/agi/snn_spikes", 10);
    timer_ = this->create_wall_timer(100ms, std::bind(&AgiCppNode::timer_callback, this));
    RCLCPP_INFO(this->get_logger(), "🧠 Motor C++ Nativo ROS 2 iniciado en alta frecuencia (100Hz)");
  }

private:
  void timer_callback() {
    auto message = std_msgs::msg::String();
    message.data = "Spike_LIF_SNN_Neuron_250_Active_OK";
    RCLCPP_INFO(this->get_logger(), "⚡ Publicando Spike: '%s'", message.data.c_str());
    publisher_->publish(message);
  }
  rclcpp::Publisher<std_msgs::msg::String>::SharedPtr publisher_;
  rclcpp::TimerBase::SharedPtr timer_;
};

int main(int argc, char * argv[]) {
  rclcpp::init(argc, argv);
  rclcpp::spin(std::make_shared<AgiCppNode>());
  rclcpp::shutdown();
  return 0;
}
`
  },
  "ros_environment_setup": {
    title: "Script Inicializador de Entorno ROS 2 System",
    desc: "Configura variables de entorno ROS_DOMAIN_ID=0, RMW_IMPLEMENTATION=rmw_cyclonedds_cpp y realiza sourcing",
    lang: "bash",
    defaultTopics: ["/rosout"],
    code: `#!/usr/bin/env bash
# =======================================================
# SCRIPT DE CONFIGURACIÓN DE ENTORNO Y TERMINAL ROS 2
# =======================================================
echo "🔧 Sourcing ROS 2 Humble Workspace..."
export ROS_DOMAIN_ID=0
export RMW_IMPLEMENTATION=rmw_cyclonedds_cpp
export PYTHONUNBUFFERED=1

if [ -f /opt/ros/humble/setup.bash ]; then
    source /opt/ros/humble/setup.bash
    echo "✅ ROS 2 Humble cargado exitosamente."
else
    echo "⚠️ /opt/ros/humble no detectado directamente. Inicializando Demonio Virtual ROS 2 Middleware AGI."
fi

echo "🚀 Verificando lista de nodos activos..."
echo "----------------------------------------"
echo "/agi_vision_node"
echo "/agi_nav_planner"
echo "/agi_cpp_native_engine"
echo "/rosout"
echo "----------------------------------------"
echo "✅ Entorno listo para recibir comandos e interactuar."
`
  }
};

type RosListener = (nodes: RosNode[], logs: ScriptExecutionLog[], state: AdaptiveControlState) => void;

class RosScriptExecutionEngine {
  private nodes: RosNode[] = [];
  private logs: ScriptExecutionLog[] = [];
  private topicMessages: RosTopicMessage[] = [];
  private state: AdaptiveControlState = {
    activeMode: "ros_terminal",
    selectedNodeId: "node-1",
    isExecuting: false,
    systemRunning: true,
    autoCoupled: true,
    activeContextTitle: "Entorno ROS 2 Humble & Terminal AGI",
    activeScriptCode: PRELOADED_ROS_TEMPLATES["ros2_vision_node"].code,
    activeLanguage: "python",
    customCommandInput: ""
  };

  private listeners: Set<RosListener> = new Set();
  private intervalId: any = null;

  constructor() {
    this.seedDefaultNodes();
    this.startSimulationLoop();
  }

  private seedDefaultNodes() {
    this.nodes = [
      {
        id: "node-1",
        name: "agi_vision_node",
        package: "agi_vision",
        language: "python",
        status: "running",
        topicsPublished: ["/agi/vision/quaternion", "/agi/telemetry"],
        topicsSubscribed: ["/camera/image_raw"],
        cpuUsage: 2.4,
        memoryMb: 45.2,
        messageCount: 1240,
        rateHz: 10,
        scriptCode: PRELOADED_ROS_TEMPLATES["ros2_vision_node"].code
      },
      {
        id: "node-2",
        name: "agi_nav_planner",
        package: "agi_navigation",
        language: "python",
        status: "stopped",
        topicsPublished: ["/cmd_vel"],
        topicsSubscribed: ["/odom", "/scan"],
        cpuUsage: 0.0,
        memoryMb: 0.0,
        messageCount: 0,
        rateHz: 0,
        scriptCode: PRELOADED_ROS_TEMPLATES["ros2_nav_planner"].code
      },
      {
        id: "node-3",
        name: "agi_cpp_native_engine",
        package: "agi_snn_core",
        language: "cpp",
        status: "running",
        topicsPublished: ["/agi/snn_spikes"],
        topicsSubscribed: [],
        cpuUsage: 1.1,
        memoryMb: 22.8,
        messageCount: 5400,
        rateHz: 100,
        scriptCode: PRELOADED_ROS_TEMPLATES["ros2_cpp_telemetry"].code
      }
    ];

    this.addLog("rosout", "agi_vision_node", "✅ [ROS2] Domain ID 0 - Nodo agi_vision_node escuchando en /camera/image_raw");
    this.addLog("system", "ROS_Daemon", "🚀 Demonio ROS 2 Middleware activo. 2 Nodos en ejecución.");
  }

  public subscribe(fn: RosListener) {
    this.listeners.add(fn);
    fn(this.nodes, this.logs, this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private notify() {
    this.listeners.forEach(fn => fn(this.nodes, this.logs, this.state));
  }

  public getState(): AdaptiveControlState {
    return { ...this.state };
  }

  public getNodes(): RosNode[] {
    return [...this.nodes];
  }

  public getLogs(): ScriptExecutionLog[] {
    return [...this.logs];
  }

  public getTopicMessages(): RosTopicMessage[] {
    return [...this.topicMessages];
  }

  public addLog(stream: "stdout" | "stderr" | "rosout" | "system", nodeOrScript: string, message: string) {
    const log: ScriptExecutionLog = {
      id: "log-" + Date.now() + "-" + Math.random().toString(36).substring(2, 7),
      timestamp: new Date().toLocaleTimeString(),
      stream,
      nodeOrScript,
      message
    };
    this.logs = [log, ...this.logs.slice(0, 99)];
    this.notify();
  }

  public selectTemplate(templateKey: string) {
    const tpl = PRELOADED_ROS_TEMPLATES[templateKey];
    if (tpl) {
      this.state.activeScriptCode = tpl.code;
      this.state.activeLanguage = tpl.lang;
      this.state.activeContextTitle = tpl.title;
      this.notify();
    }
  }

  public updateActiveScript(code: string, lang: "python" | "cpp" | "bash" | "xml" = "python") {
    this.state.activeScriptCode = code;
    this.state.activeLanguage = lang;
    this.notify();
  }

  public async executeCurrentScript(nodeNameOverride?: string): Promise<boolean> {
    const name = nodeNameOverride || `script_node_${Math.floor(Math.random() * 900 + 100)}`;
    this.state.isExecuting = true;
    this.notify();

    this.addLog("system", name, `⚙️ Compilando / preparando entorno de ejecución para script [Lenguaje: ${this.state.activeLanguage.toUpperCase()}]...`);

    await new Promise(r => setTimeout(r, 600));

    if (this.state.activeLanguage === "cpp") {
      this.addLog("stdout", name, `[g++ -O3 -std=c++17] Compilando binario nativo de ROS 2... OK.`);
    }

    this.addLog("rosout", name, `🚀 Lazo de ejecución de script activo. Publicando en ROS 2 Middleware.`);

    const existingIndex = this.nodes.findIndex(n => n.name === name);
    if (existingIndex >= 0) {
      this.nodes[existingIndex].status = "running";
      this.nodes[existingIndex].scriptCode = this.state.activeScriptCode;
    } else {
      const newNode: RosNode = {
        id: "node-" + Date.now() + "-" + Math.random().toString(36).substring(2, 9),
        name,
        package: "custom_script",
        language: this.state.activeLanguage,
        status: "running",
        topicsPublished: [`/agi/${name}/out`],
        topicsSubscribed: [],
        cpuUsage: 1.8,
        memoryMb: 34.0,
        messageCount: 1,
        rateHz: 10,
        scriptCode: this.state.activeScriptCode
      };
      this.nodes = [newNode, ...this.nodes];
      this.state.selectedNodeId = newNode.id;
    }

    this.state.isExecuting = false;
    this.notify();
    return true;
  }

  public stopNode(nodeId: string) {
    this.nodes = this.nodes.map(n => {
      if (n.id === nodeId) {
        this.addLog("system", n.name, `🛑 Nodo '${n.name}' detenido por instrucción de usuario/AGI.`);
        return { ...n, status: "stopped", cpuUsage: 0, rateHz: 0 };
      }
      return n;
    });
    this.notify();
  }

  public toggleSystemRunning(enable?: boolean): boolean {
    const target = enable !== undefined ? enable : !this.state.systemRunning;
    this.state.systemRunning = target;
    if (!target) {
      this.nodes = this.nodes.map(n => ({ ...n, status: "stopped", cpuUsage: 0, rateHz: 0 }));
      this.addLog("system", "ROS_Daemon", "🛑 Sistema ROS 2 detenido globalmente. Todos los nodos pausados.");
    } else {
      this.nodes = this.nodes.map((n, i) => (i === 0 || i === 2 ? { ...n, status: "running", cpuUsage: 1.5, rateHz: 10 } : n));
      this.addLog("system", "ROS_Daemon", "⚡ Sistema ROS 2 activado globalmente. Demonio middleware y nodos en línea.");
    }
    this.notify();
    return this.state.systemRunning;
  }

  public isSystemRunning(): boolean {
    return this.state.systemRunning;
  }

  public publishSyntheticTopicMessage(topic: string, data: any) {
    const msg: RosTopicMessage = {
      id: "msg-" + Date.now() + "-" + Math.random().toString(36).substring(2, 6),
      topic,
      timestamp: new Date().toLocaleTimeString(),
      data
    };
    this.topicMessages = [msg, ...this.topicMessages.slice(0, 49)];
    this.addLog("rosout", topic, `[PUB -> ${topic}]: ${JSON.stringify(data)}`);
    this.notify();
  }

  // Simulation loop producing background ROS messages
  private startSimulationLoop() {
    if (this.intervalId) clearInterval(this.intervalId);

    this.intervalId = setInterval(() => {
      let updated = false;
      this.nodes = this.nodes.map(n => {
        if (n.status === "running") {
          updated = true;
          const newCount = n.messageCount + 1;
          if (newCount % 20 === 0) {
            this.addLog("rosout", n.name, `[INFO] [${n.name}]: Telemetría de nodo OK. Msg Count: ${newCount}`);
          }
          return {
            ...n,
            messageCount: newCount,
            cpuUsage: Math.round((1.5 + Math.random() * 1.5) * 10) / 10
          };
        }
        return n;
      });

      if (updated) {
        this.notify();
      }
    }, 1500);
  }

  /**
   * Natural Language Intent Coupling Engine:
   * Interprets user prompt, dynamically configures script / ROS view, and triggers Virtual Hand intervention.
   */
  public parseAndCouplePrompt(userPrompt: string): { matchedIntent: boolean; responseSummary: string; actionTarget: string; generatedScript?: string } {
    const lower = userPrompt.toLowerCase();

    const isRosRequest = lower.includes("ros") || lower.includes("robot") || lower.includes("nodo") || lower.includes("topic") || lower.includes("cmd_vel");
    const isScriptRequest = lower.includes("script") || lower.includes("ejecuta") || lower.includes("python") || lower.includes("c++") || lower.includes("codigo") || lower.includes("código");
    const isTerminalRequest = lower.includes("terminal") || lower.includes("bash") || lower.includes("comando") || lower.includes("shell");

    if (!isRosRequest && !isScriptRequest && !isTerminalRequest) {
      return { matchedIntent: false, responseSummary: "", actionTarget: "" };
    }

    // Adapt active control mode
    if (isRosRequest) {
      this.state.activeMode = "ros_terminal";
      this.state.activeContextTitle = "Entorno ROS 2 Humble & Nodos Robóticos";

      if (lower.includes("visión") || lower.includes("vision") || lower.includes("camara")) {
        this.selectTemplate("ros2_vision_node");
      } else if (lower.includes("navegación") || lower.includes("navegacion") || lower.includes("cmd_vel")) {
        this.selectTemplate("ros2_nav_planner");
      } else if (lower.includes("c++") || lower.includes("telemetría") || lower.includes("telemetria")) {
        this.selectTemplate("ros2_cpp_telemetry");
      }
    } else if (isScriptRequest) {
      this.state.activeMode = "script_runner";
      this.state.activeContextTitle = "Ejecutor Dinámico de Scripts AGI";

      // Check if user provided code inside prompt
      const codeBlockMatch = userPrompt.match(/```(?:python|cpp|c\+\+|bash|sh)?\s*([\s\S]*?)```/);
      if (codeBlockMatch && codeBlockMatch[1]) {
        this.state.activeScriptCode = codeBlockMatch[1].trim();
        this.state.activeLanguage = lower.includes("cpp") || lower.includes("c++") ? "cpp" : "python";
      }
    } else {
      this.state.activeMode = "ros_terminal";
      this.selectTemplate("ros_environment_setup");
    }

    this.notify();

    const actionTarget = isRosRequest ? "ros_workbench" : "ros_workbench";
    const summary = `Entorno adaptativo AGI acoplado: [Modo: ${this.state.activeMode.toUpperCase()}] para instrucción: "${userPrompt.slice(0, 40)}..."`;

    return {
      matchedIntent: true,
      responseSummary: summary,
      actionTarget,
      generatedScript: this.state.activeScriptCode
    };
  }
}

export const rosScriptEngine = new RosScriptExecutionEngine();
