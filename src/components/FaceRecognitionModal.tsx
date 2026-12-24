import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Trash2,
  UserCheck,
  AlertTriangle,
  X,
} from "lucide-react";
import {
  assessGrayscaleQuality,
  computeFrameLivenessDelta,
  extractDescriptorFromGrayscale,
  type BiometricScope,
  type FaceQualityReport,
} from "../engine/faceBiometrics";

export interface BiometricStatusEntry {
  scope: BiometricScope;
  enrolled: boolean;
  enrolledAt: number | null;
  sampleCount: number;
  consistencyScore: number;
  threshold: number;
}

export interface FaceVerificationResult {
  scope: BiometricScope;
  token?: string;
  rootToken?: string;
  expiresAt?: number;
  confidencePercent: number;
}

interface FaceRecognitionModalProps {
  isOpen: boolean;
  onClose: () => void;
  scope: BiometricScope;
  initialMode?: "verify" | "enroll";
  architectToken?: string | null;
  onVerified: (result: FaceVerificationResult) => void;
  onStatusUpdated?: () => void;
}

const SAMPLE_SIZE = 64;

function extractSquareGrayscale(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  roi?: { x: number; y: number; size: number }
): Float32Array | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  let sx: number;
  let sy: number;
  let sSize: number;

  if (roi && roi.size >= 40) {
    sSize = Math.min(vw, vh, Math.max(40, roi.size));
    sx = Math.max(0, Math.min(vw - sSize, roi.x));
    sy = Math.max(0, Math.min(vh - sSize, roi.y));
  } else {
    sSize = Math.min(vw, vh) * 0.62;
    sx = (vw - sSize) / 2;
    sy = (vh - sSize) / 2 - vh * 0.04;
    sy = Math.max(0, Math.min(vh - sSize, sy));
  }

  // Mirror horizontally to match front-camera preview
  ctx.save();
  ctx.translate(SAMPLE_SIZE, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, sx, sy, sSize, sSize, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  ctx.restore();

  const img = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
  const gray = new Float32Array(SAMPLE_SIZE * SAMPLE_SIZE);
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4;
    gray[i] = 0.299 * img[p] + 0.587 * img[p + 1] + 0.114 * img[p + 2];
  }
  return gray;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function detectFaceRoi(
  video: HTMLVideoElement
): Promise<{ x: number; y: number; size: number } | undefined> {
  try {
    const AnyWin = window as unknown as {
      FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
        detect: (src: HTMLVideoElement) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
      };
    };
    if (typeof AnyWin.FaceDetector !== "function") return undefined;
    const detector = new AnyWin.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
    const faces = await detector.detect(video);
    if (!faces || faces.length === 0) return undefined;
    const box = faces[0].boundingBox;
    const base = Math.max(box.width, box.height) * 1.18;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    return {
      x: cx - base / 2,
      y: cy - base / 2,
      size: base,
    };
  } catch {
    return undefined;
  }
}

export const FaceRecognitionModal: React.FC<FaceRecognitionModalProps> = ({
  isOpen,
  onClose,
  scope,
  initialMode = "verify",
  architectToken,
  onVerified,
  onStatusUpdated,
}) => {
  const [mode, setMode] = useState<"verify" | "enroll">(initialMode);
  const [cameraState, setCameraState] = useState<"idle" | "starting" | "ready" | "error">("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [liveQuality, setLiveQuality] = useState<FaceQualityReport | null>(null);

  const [statusLoading, setStatusLoading] = useState(false);
  const [profileStatus, setProfileStatus] = useState<Record<BiometricScope, BiometricStatusEntry | null>>({
    architect: null,
    root: null,
  });

  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanStageText, setScanStageText] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [enrollBoth, setEnrollBoth] = useState(true);
  const [currentPassword, setCurrentPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch("/api/biometrics/face/status");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success) {
        setProfileStatus({
          architect: data.architect || null,
          root: data.root || null,
        });
      }
    } catch {
      // Non-blocking status check
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);
    setLiveQuality(null);
    setCameraState("starting");

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setCameraState("error");
      setCameraError(
        "La cámara delantera no está disponible en este navegador o contexto. Abre la aplicación desde HTTPS en un dispositivo con cámara."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState("ready");
    } catch (err: any) {
      setCameraState("error");
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setCameraError(
          "Permiso de cámara denegado. Autoriza el acceso a la cámara delantera en tu navegador y vuelve a intentar."
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setCameraError(
          "No se detectó ninguna cámara delantera en este dispositivo."
        );
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        setCameraError(
          "La cámara delantera está siendo utilizada por otra aplicación."
        );
      } else {
        setCameraError(
          "No se pudo activar la cámara delantera en este entorno. Verifica permisos y conexión HTTPS."
        );
      }
    }
  }, [stopCamera]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCameraState("idle");
      setActionError(null);
      setActionSuccess(null);
      setConfirmDelete(false);
      setScanProgress(0);
      setScanStageText("");
      return;
    }
    setMode(initialMode);
    setActionError(null);
    setActionSuccess(null);
    setConfirmDelete(false);
    void fetchStatus();
    void startCamera();

    return () => {
      stopCamera();
    };
  }, [isOpen, initialMode, fetchStatus, startCamera, stopCamera]);

  // Periodically check live frame quality while camera is active
  useEffect(() => {
    if (!isOpen || cameraState !== "ready" || isScanning) return;
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      const gray = extractSquareGrayscale(video, canvas);
      if (!gray) return;
      setLiveQuality(assessGrayscaleQuality(gray, SAMPLE_SIZE, SAMPLE_SIZE));
    }, 650);
    return () => window.clearInterval(interval);
  }, [isOpen, cameraState, isScanning]);

  if (!isOpen) return null;

  const currentProfile = profileStatus[scope];
  const scopeLabel = scope === "root" ? "Modo Root" : "Arquitecto";
  const accentColor = scope === "root" ? "rose" : "amber";

  const handleCaptureAndVerify = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || cameraState !== "ready") {
      setActionError("Activa la cámara delantera antes de iniciar la verificación facial.");
      return;
    }

    setIsScanning(true);
    setActionError(null);
    setActionSuccess(null);
    setScanProgress(10);
    setScanStageText("Alineando encuadre frontal...");

    try {
      const roi = await detectFaceRoi(video);
      const frames: Float32Array[] = [];
      const descriptors: number[][] = [];
      const totalFrames = 3;

      for (let i = 0; i < totalFrames; i++) {
        setScanStageText(`Capturando cuadro ${i + 1} de ${totalFrames} (mueve levemente el rostro)...`);
        setScanProgress(20 + i * 22);
        const gray = extractSquareGrayscale(video, canvas, roi);
        if (!gray) {
          throw new Error("No se pudo leer el cuadro de la cámara delantera.");
        }
        const quality = assessGrayscaleQuality(gray, SAMPLE_SIZE, SAMPLE_SIZE);
        setLiveQuality(quality);
        if (!quality.ok && i === 0) {
          throw new Error(quality.issues[0] || "Calidad de imagen insuficiente para verificar.");
        }
        frames.push(gray);
        descriptors.push(extractDescriptorFromGrayscale(gray, SAMPLE_SIZE, SAMPLE_SIZE));
        if (i < totalFrames - 1) {
          await waitMs(280);
        }
      }

      const livenessDelta = computeFrameLivenessDelta(frames);
      // Average descriptor across verification frames for stability
      const dim = descriptors[0].length;
      const avgRaw = new Array<number>(dim).fill(0);
      for (const d of descriptors) {
        for (let k = 0; k < dim; k++) avgRaw[k] += d[k];
      }
      let normSq = 0;
      for (let k = 0; k < dim; k++) normSq += avgRaw[k] * avgRaw[k];
      const norm = Math.sqrt(normSq) || 1;
      const avgDescriptor = avgRaw.map((v) => Number((v / norm).toFixed(6)));

      setScanProgress(85);
      setScanStageText("Verificando firma biométrica en el servidor...");

      const res = await fetch("/api/biometrics/face/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          descriptor: avgDescriptor,
          livenessDelta,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data?.success || !data?.matched) {
        setActionError(
          data?.reason || data?.error || "El rostro no coincidió con el perfil registrado."
        );
        setScanProgress(0);
        setScanStageText("");
        return;
      }

      setScanProgress(100);
      setScanStageText("Identidad confirmada.");
      setActionSuccess(
        `Verificación exitosa (${data.confidencePercent || 0}% de similitud).`
      );

      window.setTimeout(() => {
        onVerified({
          scope,
          token: data.token,
          rootToken: data.rootToken,
          expiresAt: data.expiresAt,
          confidencePercent: data.confidencePercent || 0,
        });
        onClose();
      }, 650);
    } catch (err: any) {
      setActionError(err?.message || "Error durante la verificación facial.");
      setScanProgress(0);
      setScanStageText("");
    } finally {
      setIsScanning(false);
    }
  };

  const handleCaptureAndEnroll = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || cameraState !== "ready") {
      setActionError("Activa la cámara delantera antes de registrar tu rostro.");
      return;
    }

    if (!architectToken && !currentPassword.trim()) {
      setActionError(
        "Para registrar o actualizar el rostro ingresa la clave única del Arquitecto o desbloquea primero esa solapa."
      );
      return;
    }

    setIsScanning(true);
    setActionError(null);
    setActionSuccess(null);
    setScanProgress(10);
    setScanStageText("Iniciando captura frontal de referencia...");

    try {
      const roi = await detectFaceRoi(video);
      const frames: Float32Array[] = [];
      const samples: number[][] = [];
      const totalCaptures = 4;

      for (let i = 0; i < totalCaptures; i++) {
        setScanStageText(`Muestra ${i + 1} de ${totalCaptures}: gira muy levemente la cabeza...`);
        setScanProgress(15 + i * 17);
        const gray = extractSquareGrayscale(video, canvas, roi);
        if (!gray) {
          throw new Error("No se pudo capturar la imagen de la cámara.");
        }
        const quality = assessGrayscaleQuality(gray, SAMPLE_SIZE, SAMPLE_SIZE);
        setLiveQuality(quality);
        if (!quality.ok) {
          throw new Error(quality.issues[0] || "Mejora la iluminación y centra tu rostro.");
        }
        frames.push(gray);
        samples.push(extractDescriptorFromGrayscale(gray, SAMPLE_SIZE, SAMPLE_SIZE));
        if (i < totalCaptures - 1) {
          await waitMs(320);
        }
      }

      const livenessDelta = computeFrameLivenessDelta(frames);
      setScanProgress(85);
      setScanStageText("Guardando descriptor biométrico...");

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (architectToken) {
        headers.Authorization = `Bearer ${architectToken}`;
      }

      const res = await fetch("/api/biometrics/face/enroll", {
        method: "POST",
        headers,
        body: JSON.stringify({
          scope: enrollBoth ? "both" : scope,
          samples,
          livenessDelta,
          currentPassword: architectToken ? undefined : currentPassword.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setActionError(data?.error || "No se pudo guardar el registro biométrico.");
        setScanProgress(0);
        setScanStageText("");
        return;
      }

      setCurrentPassword("");
      setProfileStatus({
        architect: data.architect || profileStatus.architect,
        root: data.root || profileStatus.root,
      });
      setScanProgress(100);
      setScanStageText("Registro completado.");
      setActionSuccess(
        `Rostro registrado correctamente (${Math.round((data.consistencyScore || 0) * 100)}% consistencia)${
          enrollBoth ? " para Arquitecto y Modo Root" : ""
        }.`
      );
      onStatusUpdated?.();
    } catch (err: any) {
      setActionError(err?.message || "Error al registrar el rostro.");
      setScanProgress(0);
      setScanStageText("");
    } finally {
      setIsScanning(false);
    }
  };

  const handleDeleteProfile = async () => {
    if (!architectToken && !currentPassword.trim()) {
      setActionError("Ingresa la clave única del Arquitecto para eliminar el perfil biométrico.");
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (architectToken) headers.Authorization = `Bearer ${architectToken}`;
      const res = await fetch(`/api/biometrics/face/${scope}`, {
        method: "DELETE",
        headers,
        body: JSON.stringify({
          currentPassword: architectToken ? undefined : currentPassword.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setActionError(data?.error || "No se pudo eliminar el perfil facial.");
        return;
      }
      setConfirmDelete(false);
      setCurrentPassword("");
      setProfileStatus({
        architect: data.architect || null,
        root: data.root || null,
      });
      setActionSuccess("Perfil biométrico eliminado correctamente.");
      onStatusUpdated?.();
    } catch (err: any) {
      setActionError(err?.message || "Error de conexión al eliminar el perfil.");
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="face-modal-title"
    >
      <div
        className={`relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border ${
          accentColor === "rose" ? "border-rose-500/40" : "border-amber-500/40"
        } shadow-2xl text-slate-100`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-slate-950/70 sticky top-0 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`p-2.5 rounded-xl border ${
                accentColor === "rose"
                  ? "bg-rose-500/15 border-rose-500/40 text-rose-400"
                  : "bg-amber-500/15 border-amber-500/40 text-amber-400"
              }`}
            >
              <ScanFace className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="face-modal-title" className="text-sm font-black uppercase tracking-wide truncate">
                Reconocimiento Facial — {scopeLabel}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Verificación biométrica con la cámara delantera del dispositivo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar reconocimiento facial"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Mode Tabs */}
          <div className="flex items-center gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode("verify");
                setActionError(null);
                setActionSuccess(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                mode === "verify"
                  ? accentColor === "rose"
                    ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                    : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Verificar Rostro</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("enroll");
                setActionError(null);
                setActionSuccess(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                mode === "enroll"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>Registrar / Actualizar</span>
            </button>
          </div>

          {/* Current Enrollment Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
            <div className="flex items-center gap-2">
              {statusLoading ? (
                <RefreshCw className="w-3.5 h-3.5 text-slate-400 animate-spin" />
              ) : currentProfile?.enrolled ? (
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              ) : (
                <Lock className="w-4 h-4 text-slate-500" />
              )}
              <span className="text-slate-300">
                {currentProfile?.enrolled
                  ? `Rostro registrado (${currentProfile.sampleCount} muestras • umbral ${Math.round(
                      currentProfile.threshold * 100
                    )}%)`
                  : "Aún no hay un rostro registrado para este acceso."}
              </span>
            </div>
            {currentProfile?.enrolled && currentProfile.enrolledAt && (
              <span className="text-[10px] font-mono text-slate-500">
                {new Date(currentProfile.enrolledAt).toLocaleDateString("es-ES")}
              </span>
            )}
          </div>

          {/* Front Camera Viewfinder */}
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 aspect-[4/3] flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover -scale-x-100 ${
                cameraState === "ready" ? "opacity-100" : "opacity-0"
              }`}
            />
            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

            {/* Oval Guide Overlay when Ready */}
            {cameraState === "ready" && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <div
                  className={`w-48 h-60 sm:w-52 sm:h-64 rounded-[50%] border-2 transition-colors ${
                    isScanning
                      ? "border-cyan-400 shadow-[0_0_24px_rgba(34,211,238,0.45)]"
                      : liveQuality?.ok
                      ? "border-emerald-400/90 shadow-[0_0_20px_rgba(52,211,153,0.3)]"
                      : "border-amber-400/70"
                  }`}
                />
                {liveQuality && !isScanning && (
                  <div
                    className={`mt-3 px-3 py-1 rounded-full text-[10px] font-mono font-bold backdrop-blur-md border ${
                      liveQuality.ok
                        ? "bg-emerald-950/75 border-emerald-500/40 text-emerald-300"
                        : "bg-amber-950/75 border-amber-500/40 text-amber-300"
                    }`}
                  >
                    {liveQuality.ok
                      ? `Luz y encuadre óptimos (${Math.round(liveQuality.qualityScore * 100)}%)`
                      : liveQuality.issues[0] || "Ajusta tu posición frente a la cámara"}
                  </div>
                )}
              </div>
            )}

            {/* Loading / Error Overlays */}
            {cameraState === "starting" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-300 p-4 text-center">
                <RefreshCw className="w-7 h-7 animate-spin text-cyan-400" />
                <span className="text-xs font-mono">Activando cámara delantera...</span>
              </div>
            )}

            {cameraState === "error" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-slate-950/95">
                <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-400">
                  <CameraOff className="w-6 h-6" />
                </div>
                <p className="text-xs text-slate-300 max-w-sm leading-relaxed">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-100 flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reintentar cámara</span>
                </button>
              </div>
            )}

            {/* Scanning Progress Bar */}
            {isScanning && (
              <div className="absolute bottom-0 inset-x-0 bg-slate-950/85 backdrop-blur-sm px-4 py-3 space-y-1.5 border-t border-cyan-500/30">
                <div className="flex items-center justify-between text-[11px] font-mono text-cyan-300">
                  <span className="truncate">{scanStageText}</span>
                  <span>{scanProgress}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-300"
                    style={{ width: `${scanProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Alerts */}
          {actionError && (
            <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span className="flex-1">{actionError}</span>
            </div>
          )}

          {actionSuccess && (
            <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span className="flex-1">{actionSuccess}</span>
            </div>
          )}

          {/* Enroll Authorization Fields */}
          {mode === "enroll" && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              {architectToken ? (
                <div className="flex items-center gap-2 text-xs text-emerald-300">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Sesión de Arquitecto activa: autorizado para registrar o actualizar el rostro.</span>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="face-enroll-password"
                    className="text-[11px] font-mono text-slate-300 flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>Clave única del Arquitecto (requerida para registrar)</span>
                  </label>
                  <div className="relative">
                    <input
                      id="face-enroll-password"
                      type={showPassword ? "text" : "password"}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Ingresa la clave única..."
                      className="w-full rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 focus:outline-none px-3 py-2 pr-10 text-xs font-mono text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Ocultar clave" : "Mostrar clave"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={enrollBoth}
                  onChange={(e) => setEnrollBoth(e.target.checked)}
                  className="accent-cyan-500 rounded"
                />
                <span>Usar este mismo rostro para Arquitecto y Modo Root</span>
              </label>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            {mode === "verify" ? (
              <button
                type="button"
                onClick={() => void handleCaptureAndVerify()}
                disabled={cameraState !== "ready" || isScanning || !currentProfile?.enrolled}
                className={`flex-1 py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45 ${
                  accentColor === "rose"
                    ? "bg-rose-600 hover:bg-rose-500 text-white"
                    : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                }`}
              >
                {isScanning ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <ScanFace className="w-4 h-4" />
                )}
                <span>
                  {isScanning ? "Analizando rostro..." : "Verificar con Cámara Delantera"}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleCaptureAndEnroll()}
                  disabled={cameraState !== "ready" || isScanning}
                  className="flex-1 py-3 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  {isScanning ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  <span>{isScanning ? "Registrando muestras..." : "Capturar y Registrar Rostro"}</span>
                </button>

                {currentProfile?.enrolled &&
                  (confirmDelete ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40">
                      <span className="text-[11px] text-rose-200">¿Borrar?</span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteProfile()}
                        className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Sí
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="px-3 py-3 rounded-xl bg-slate-800 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 transition-colors cursor-pointer"
                      title="Eliminar rostro registrado"
                      aria-label="Eliminar rostro registrado"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ))}
              </>
            )}
          </div>

          {/* Privacy note */}
          <p className="text-[11px] text-slate-400 leading-relaxed pt-2 border-t border-slate-800/80">
            Privacidad: el análisis ocurre en tu dispositivo usando la cámara delantera y solo se guarda un vector numérico de rasgos con verificación de integridad en el servidor. No se almacenan ni envían fotografías.
          </p>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
