import { useState, useEffect, useCallback } from "react";
import { ownerFetch } from "../utils/ownerSessionBridge";

export interface TelemetryState {
  engineStatus: "idle" | "running" | "paused" | "offline" | string;
  temperature: number;
  cpuUsage: number;
  memoryUsage: number;
  inferenceSpeed: number; // tok/s o iter/s
  threads: number;
  temperatureControl: number;
  topK: number;
  topP: number;
  maxTokens: number;
  latencyMs: number;
  lastUpdated: number;
}

export function useGlobalTelemetry(sessionId: string = "termux-dev-default") {
  const [telemetry, setTelemetry] = useState<TelemetryState>({
    engineStatus: "offline",
    temperature: 36.2,
    cpuUsage: 0,
    memoryUsage: 0,
    inferenceSpeed: 0,
    threads: 4,
    temperatureControl: 0.7,
    topK: 40,
    topP: 0.9,
    maxTokens: 512,
    latencyMs: 15,
    lastUpdated: Date.now()
  });

  const [latency, setLatency] = useState<number>(0); // Latencia RTT Nube-Cliente
  const [lastSyncTime, setLastSyncTime] = useState<number>(Date.now());
  const [syncStatus, setSyncStatus] = useState<"connected" | "syncing" | "error">("connected");

  const syncTelemetry = useCallback(async () => {
    const tStart = Date.now();
    setSyncStatus("syncing");
    try {
      const res = await ownerFetch(`/api/termux/telemetry?sessionId=${encodeURIComponent(sessionId)}`);
      const rtt = Date.now() - tStart;
      setLatency(rtt);
      
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.telemetryState) {
          setTelemetry(data.telemetryState);
          setLastSyncTime(Date.now());
          setSyncStatus("connected");
        } else {
          setSyncStatus("error");
        }
      } else {
        setSyncStatus("error");
      }
    } catch (e) {
      console.error("Error sincronizando telemetría global:", e);
      setSyncStatus("error");
    }
  }, [sessionId]);

  const updateTelemetryControl = useCallback(async (updates: Partial<TelemetryState>) => {
    // Actualización optimista local
    setTelemetry(prev => ({
      ...prev,
      ...updates,
      lastUpdated: Date.now()
    }));

    try {
      const tStart = Date.now();
      const res = await ownerFetch("/api/termux/telemetry/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          telemetryState: updates
        })
      });
      const rtt = Date.now() - tStart;
      setLatency(rtt);

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.telemetryState) {
          setTelemetry(data.telemetryState);
          setLastSyncTime(Date.now());
        }
      }
    } catch (e) {
      console.error("Error enviando variables de control de telemetría:", e);
    }
  }, [sessionId]);

  useEffect(() => {
    syncTelemetry();
    const interval = setInterval(syncTelemetry, 2000);
    return () => clearInterval(interval);
  }, [syncTelemetry]);

  // Devuelve la latencia total estimada (Ida y Vuelta cliente-nube + proceso de fondo)
  const totalEstimatedLatency = latency + (telemetry.latencyMs || 0);

  return {
    telemetry,
    latency,
    totalEstimatedLatency,
    lastSyncTime,
    syncStatus,
    updateTelemetryControl,
    forceSync: syncTelemetry
  };
}
