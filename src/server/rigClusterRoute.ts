import type { Express, Request, Response } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { issueRigWorkerToken, revokeRigWorkerToken, verifyRigWorkerToken } from "./webLockdownMiddleware";

export type BridgeStrategy =
  | "vulkan-pipeline"
  | "vulkan-swarm"
  | "vulkan-single"
  | "opencl-directml"
  | "cpu-safe-audit";

export type PreferredRigMode = "auto" | "vulkan-pipeline" | "vulkan-swarm" | "opencl-fallback";

export interface RigGpuAudit {
  slotIndex: number;
  name: string;
  vendor: string;
  vramMb: number;
  pnpErrorCode: number;
  status: string;
  driverVersion: string;
  pnpDeviceId?: string;
  functional: boolean;
  blockerReason?: string;
}

export interface RigHardwareAudit {
  hostname: string;
  osVersion: string;
  cpuName: string;
  cpuCores: number;
  totalRamMb: number;
  freeRamMb: number;
  pagefileTotalMb: number;
  pagefileFreeMb: number;
  vulkanAvailable: boolean;
  openclAvailable: boolean;
  llamaServerInstalled: boolean;
  llamaServerPath?: string;
  ollamaInstalled: boolean;
  localEngineActive: boolean;
  localEnginePort: number;
  detectedModelFile?: string;
  gpus: RigGpuAudit[];
}

export interface RigBridgeDecision {
  activeBridge: BridgeStrategy;
  functionalGpuCount: number;
  totalGpuCount: number;
  totalVramMb: number;
  usableVramMb: number;
  maxRecommendedModelB: string;
  llamaArgs: string[];
  blockers: string[];
  remediations: string[];
  summary: string;
}

export interface RigJob {
  id: string;
  type: "infer" | "reaudit" | "bench";
  prompt?: string;
  systemPrompt?: string;
  maxTokens?: number;
  temperature?: number;
  status: "pending" | "executing" | "completed" | "error";
  createdAt: number;
  completedAt?: number;
  output?: string;
  metrics?: Record<string, any>;
  error?: string;
}

export interface MiningRigSession {
  rigId: string;
  name: string;
  preferredMode: PreferredRigMode;
  createdAt: number;
  lastSeen: number;
  revoked: boolean;
  audit: RigHardwareAudit | null;
  decision: RigBridgeDecision | null;
  pendingJobs: RigJob[];
  history: RigJob[];
}

const RIG_ONLINE_TTL_MS = 20_000;
const rigSessions = new Map<string, MiningRigSession>();
const jobWaiters = new Map<string, Array<(job: RigJob) => void>>();

function sanitizePsSingleQuoted(value: string, maxLen = 256): string {
  return String(value || "")
    .replace(/[\r\n\0`]/g, "")
    .slice(0, maxLen)
    .replace(/'/g, "''");
}

function sanitizeRigId(value: string): string {
  const cleaned = String(value || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 48);
  return cleaned || `rig-win-${crypto.randomBytes(3).toString("hex")}`;
}

export function evaluateRigHardwareAudit(
  audit: RigHardwareAudit,
  preferredMode: PreferredRigMode = "auto"
): RigBridgeDecision {
  const gpus = Array.isArray(audit.gpus) ? audit.gpus : [];
  const normalizedGpus: RigGpuAudit[] = gpus.map((gpu, idx) => {
    const pnpErrorCode = typeof gpu.pnpErrorCode === "number" ? gpu.pnpErrorCode : 0;
    const vramMb = typeof gpu.vramMb === "number" && Number.isFinite(gpu.vramMb) ? gpu.vramMb : 0;
    const vendor = String(gpu.vendor || gpu.name || "Unknown");
    const isBasicDisplay = /microsoft basic display|virtual|remote|vga compatible/i.test(gpu.name || "");
    const functional = pnpErrorCode === 0 && !isBasicDisplay && vramMb >= 1024;
    let blockerReason: string | undefined;

    if (pnpErrorCode === 12) {
      blockerReason = "BIOS Code 12: faltan recursos PCI (habilitar Above 4G Decoding).";
    } else if (pnpErrorCode === 43) {
      blockerReason = "Error 43: fallo de driver/riser PCIe x1 o VBIOS modificada de minería.";
    } else if (pnpErrorCode === 22) {
      blockerReason = "Dispositivo deshabilitado en Administrador de Dispositivos.";
    } else if (pnpErrorCode === 28) {
      blockerReason = "Controlador no instalado para esta GPU.";
    } else if (pnpErrorCode !== 0) {
      blockerReason = `Error PnP Windows código ${pnpErrorCode}.`;
    } else if (isBasicDisplay) {
      blockerReason = "Usa adaptador básico de Microsoft; falta driver gráfico.";
    } else if (vramMb < 1024) {
      blockerReason = `VRAM insuficiente (${vramMb} MB) para inferencia GPU.`;
    }

    return {
      ...gpu,
      slotIndex: typeof gpu.slotIndex === "number" ? gpu.slotIndex : idx,
      vendor,
      vramMb,
      pnpErrorCode,
      functional,
      blockerReason,
    };
  });

  audit.gpus = normalizedGpus;

  const functionalGpus = normalizedGpus.filter((g) => g.functional);
  const brokenGpus = normalizedGpus.filter((g) => !g.functional);
  const totalVramMb = normalizedGpus.reduce((sum, g) => sum + g.vramMb, 0);
  const usableVramMb = functionalGpus.reduce((sum, g) => sum + g.vramMb, 0);

  const blockers: string[] = [];
  const remediations: string[] = [];

  if (brokenGpus.some((g) => g.pnpErrorCode === 12)) {
    blockers.push("Error PCI Code 12 detectado en una o más tarjetas del rig.");
    remediations.push(
      "En el BIOS de la placa base minera activa 'Above 4G Decoding' = Enabled y cambia 'PCIe Link Speed' a Gen1 o Gen2."
    );
  }
  if (brokenGpus.some((g) => g.pnpErrorCode === 43)) {
    blockers.push("Error 43 detectado en GPU (común en risers x1 o VBIOS de minería ETH).");
    remediations.push(
      "Verifica alimentación PCIe 6/8-pin del riser, reinstala AMD Adrenalin o restaura/parchea firma de VBIOS si la placa fue flasheada para minería."
    );
  }
  if (brokenGpus.some((g) => g.pnpErrorCode === 28 || /microsoft basic/i.test(g.name || ""))) {
    blockers.push("Una o más GPUs no tienen driver gráfico activo.");
    remediations.push(
      "Instala el paquete oficial AMD Software Adrenalin (o controlador Vulkan compatible) para exponer la VRAM al runtime."
    );
  }
  if (!audit.vulkanAvailable) {
    blockers.push("No se detectó runtime Vulkan (vulkan-1.dll) en Windows.");
    remediations.push(
      "Instala driver AMD Adrenalin reciente o Vulkan Runtime; Vulkan evita usar PyTorch/ROCm pesado en los 4 GB de RAM del rig."
    );
  }
  if (audit.totalRamMb > 0 && audit.totalRamMb <= 5120) {
    if (audit.pagefileTotalMb < 16384) {
      blockers.push(
        `RAM del sistema crítica (${audit.totalRamMb} MB) con archivo de paginación bajo (${audit.pagefileTotalMb} MB).`
      );
      remediations.push(
        "Configura un archivo de paginación (pagefile.sys) de 16 GB a 24 GB en el SSD para absorber picos al cargar modelos sin agotar los 4 GB de RAM."
      );
    } else {
      remediations.push(
        `RAM del host ajustada (${audit.totalRamMb} MB), mitigada con pagefile de ${audit.pagefileTotalMb} MB y streaming directo hacia VRAM.`
      );
    }
  }
  if (audit.cpuCores > 0 && audit.cpuCores <= 2) {
    remediations.push(
      `CPU de ${audit.cpuCores} núcleos detectado: el backend en la nube asumirá RAG, tokenización, scraping y orquestación; el rig ejecutará únicamente álgebra en VRAM.`
    );
  }

  let activeBridge: BridgeStrategy = "cpu-safe-audit";
  let llamaArgs: string[] = [];

  if (preferredMode !== "opencl-fallback" && audit.vulkanAvailable && functionalGpus.length >= 2) {
    if (preferredMode === "vulkan-swarm") {
      activeBridge = "vulkan-swarm";
      const targetIdx = functionalGpus[0].slotIndex;
      llamaArgs = [
        "--host", "127.0.0.1",
        "--port", "8089",
        "-ngl", "999",
        "--main-gpu", String(targetIdx),
        "--split-mode", "none",
        "-c", "2048",
        "-t", String(Math.max(1, Math.min(2, audit.cpuCores || 2))),
        "--no-warmup",
      ];
    } else {
      activeBridge = "vulkan-pipeline";
      llamaArgs = [
        "--host", "127.0.0.1",
        "--port", "8089",
        "-ngl", "999",
        "--split-mode", "layer",
        "-c", "2048",
        "-t", String(Math.max(1, Math.min(2, audit.cpuCores || 2))),
        "--no-warmup",
      ];
    }
  } else if (audit.vulkanAvailable && functionalGpus.length === 1) {
    activeBridge = "vulkan-single";
    llamaArgs = [
      "--host", "127.0.0.1",
      "--port", "8089",
      "-ngl", "999",
      "--main-gpu", String(functionalGpus[0].slotIndex),
      "--split-mode", "none",
      "-c", "2048",
      "-t", String(Math.max(1, Math.min(2, audit.cpuCores || 2))),
      "--no-warmup",
    ];
  } else if (audit.openclAvailable && functionalGpus.length >= 1) {
    activeBridge = "opencl-directml";
    remediations.push(
      "Puente alternativo OpenCL/DirectML activo por ausencia de Vulkan completo. El agente sigue aceptando cargas compatibles."
    );
  } else {
    activeBridge = "cpu-safe-audit";
    remediations.push(
      "Modo puente seguro activo (<40 MB RAM): el backend en la nube mantiene la inferencia principal mientras el rig vigila cada 30s la recuperación de drivers o GPUs."
    );
  }

  let maxRecommendedModelB = "Solo modo nube / diagnóstico (0 GB VRAM usable)";
  if (usableVramMb >= 42000) {
    maxRecommendedModelB = "Hasta 70B Q4_K_M / 32B Q6_K en Pipeline 6xGPU";
  } else if (usableVramMb >= 28000) {
    maxRecommendedModelB = "Hasta 32B Q4_K_M repartido por capas";
  } else if (usableVramMb >= 14000) {
    maxRecommendedModelB = "Hasta 14B Q4_K_M / 22B Q3_K_M";
  } else if (usableVramMb >= 6500) {
    maxRecommendedModelB = "Modelos 7B - 9B Q4_K_M (1 GPU activa)";
  } else if (usableVramMb >= 3500) {
    maxRecommendedModelB = "Modelos compactos 1.5B - 3B Q4_K_M";
  }

  const summary =
    functionalGpus.length > 0
      ? `Puente ${activeBridge} activo: ${functionalGpus.length}/${normalizedGpus.length} GPUs funcionales (${Math.round(
          usableVramMb / 1024
        )} GB VRAM útil).`
      : `Sin GPUs funcionales aún (${normalizedGpus.length} detectadas): operando en puente adaptativo ${activeBridge} sin bloquear la nube.`;

  return {
    activeBridge,
    functionalGpuCount: functionalGpus.length,
    totalGpuCount: normalizedGpus.length,
    totalVramMb,
    usableVramMb,
    maxRecommendedModelB,
    llamaArgs,
    blockers,
    remediations,
    summary,
  };
}

export function generateWindowsRigScript(opts: {
  rigId: string;
  rigName: string;
  rigToken: string;
  serverOrigin: string;
  preferredMode: PreferredRigMode;
  autoBootstrapLlama: boolean;
  ggufPath?: string;
}): string {
  const safeOrigin = sanitizePsSingleQuoted(opts.serverOrigin, 300);
  const safeRigId = sanitizePsSingleQuoted(opts.rigId, 64);
  const safeRigName = sanitizePsSingleQuoted(opts.rigName, 80);
  const safeToken = sanitizePsSingleQuoted(opts.rigToken, 512);
  const safeMode = sanitizePsSingleQuoted(opts.preferredMode, 32);
  const safeGguf = sanitizePsSingleQuoted(opts.ggufPath || "", 300);
  const bootstrapFlag = opts.autoBootstrapLlama ? "$true" : "$false";

  return `# ============================================================================
# COGNITIVE AGI - AUTÓMATA ADAPTATIVO PARA RIG MINERO WINDOWS (6x GPU / 4GB RAM)
# Rig ID: ${safeRigId} (${safeRigName})
# Modo Preferido: ${safeMode}
# Diseñado para operar con <50 MB de RAM de host, sin Python/Docker.
# ============================================================================
$ErrorActionPreference = 'Continue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$RigId = '${safeRigId}'
$RigName = '${safeRigName}'
$ServerOrigin = '${safeOrigin}'.TrimEnd('/')
$RigToken = '${safeToken}'
$PreferredMode = '${safeMode}'
$AutoBootstrap = ${bootstrapFlag}
$CustomGgufPath = '${safeGguf}'

$BaseDir = Join-Path $env:USERPROFILE '.cogni-rig'
$BinDir = Join-Path $BaseDir 'bin'
$ModelsDir = Join-Path $BaseDir 'models'
New-Item -ItemType Directory -Force -Path $BinDir, $ModelsDir | Out-Null

$Headers = @{
  'X-Rig-Token' = $RigToken
  'Content-Type' = 'application/json'
}

Write-Host ""
Write-Host "=========================================================" -ForegroundColor Cyan
Write-Host "  COGNITIVE AGI - AUTOMATA RIG MINERO ($RigName)" -ForegroundColor Cyan
Write-Host "  Backend Nube: $ServerOrigin" -ForegroundColor DarkCyan
Write-Host "=========================================================" -ForegroundColor Cyan

function Get-RegistryVramMapMb {
  $map = @{}
  try {
    $regBase = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}'
    Get-ChildItem -Path $regBase -ErrorAction SilentlyContinue | ForEach-Object {
      try {
        $props = Get-ItemProperty -Path $_.PSPath -ErrorAction SilentlyContinue
        if ($props.DriverDesc -and $props.'HardwareInformation.qwMemorySize') {
          $qw = [double]$props.'HardwareInformation.qwMemorySize'
          if ($qw -gt 0) {
            $mb = [math]::Round($qw / 1MB)
            $key = [string]$props.DriverDesc
            if (-not $map.ContainsKey($key)) { $map[$key] = $mb }
          }
        }
      } catch {}
    }
  } catch {}
  return $map
}

function Invoke-HardwareAudit {
  $cpu = Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1
  $os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
  $pf = Get-CimInstance Win32_PageFileUsage -ErrorAction SilentlyContinue
  $pnpList = Get-CimInstance Win32_PnPEntity -Filter "PNPClass='Display'" -ErrorAction SilentlyContinue
  $videoList = Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue
  $regVram = Get-RegistryVramMapMb

  $totalRamMb = if ($os) { [math]::Round(($os.TotalVisibleMemorySize * 1KB) / 1MB) } else { 0 }
  $freeRamMb = if ($os) { [math]::Round(($os.FreePhysicalMemory * 1KB) / 1MB) } else { 0 }
  $pfTotalMb = 0
  $pfFreeMb = 0
  if ($pf) {
    foreach ($p in $pf) {
      $pfTotalMb += [int]$p.AllocatedBaseSize
      $pfFreeMb += [int]([math]::Max(0, $p.AllocatedBaseSize - $p.CurrentUsage))
    }
  }

  $vulkanDll = Join-Path $env:SystemRoot 'System32\\vulkan-1.dll'
  $openclDll = Join-Path $env:SystemRoot 'System32\\OpenCL.dll'
  $vulkanOk = Test-Path $vulkanDll
  $openclOk = Test-Path $openclDll

  $llamaLocal = Join-Path $BinDir 'llama-server.exe'
  $llamaCmd = Get-Command 'llama-server.exe' -ErrorAction SilentlyContinue
  $llamaPath = if (Test-Path $llamaLocal) { $llamaLocal } elseif ($llamaCmd) { $llamaCmd.Source } else { $null }
  $ollamaCmd = Get-Command 'ollama.exe' -ErrorAction SilentlyContinue

  $ggufFile = $null
  if ($CustomGgufPath -and (Test-Path $CustomGgufPath)) {
    $ggufFile = $CustomGgufPath
  } else {
    $foundGguf = Get-ChildItem -Path $ModelsDir -Filter '*.gguf' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($foundGguf) { $ggufFile = $foundGguf.FullName }
  }

  $localPortActive = $false
  try {
    $tcp = Test-NetConnection -ComputerName '127.0.0.1' -Port 8089 -WarningAction SilentlyContinue -InformationLevel Quiet
    $localPortActive = [bool]$tcp
  } catch { $localPortActive = $false }

  $gpus = @()
  $idx = 0
  foreach ($vc in $videoList) {
    $pnpMatch = $pnpList | Where-Object { $_.PNPDeviceID -eq $vc.PNPDeviceID } | Select-Object -First 1
    $errCode = if ($pnpMatch) { [int]$pnpMatch.ConfigManagerErrorCode } elseif ($vc.ConfigManagerErrorCode -ne $null) { [int]$vc.ConfigManagerErrorCode } else { 0 }
    $vramMb = if ($vc.AdapterRAM) { [math]::Round([double]$vc.AdapterRAM / 1MB) } else { 0 }
    if ($regVram.ContainsKey([string]$vc.Name) -and $regVram[[string]$vc.Name] -gt $vramMb) {
      $vramMb = [int]$regVram[[string]$vc.Name]
    }
    $vendor = 'Unknown'
    if ($vc.Name -match 'AMD|Radeon') { $vendor = 'AMD' }
    elseif ($vc.Name -match 'NVIDIA|GeForce|RTX|GTX') { $vendor = 'NVIDIA' }
    elseif ($vc.Name -match 'Intel') { $vendor = 'Intel' }

    $gpus += @{
      slotIndex = $idx
      name = [string]$vc.Name
      vendor = $vendor
      vramMb = $vramMb
      pnpErrorCode = $errCode
      status = [string]$vc.Status
      driverVersion = [string]$vc.DriverVersion
      pnpDeviceId = [string]$vc.PNPDeviceID
      functional = ($errCode -eq 0 -and $vramMb -ge 1024 -and $vc.Name -notmatch 'Microsoft Basic')
    }
    $idx++
  }

  return @{
    hostname = $env:COMPUTERNAME
    osVersion = if ($os) { [string]$os.Caption } else { 'Windows' }
    cpuName = if ($cpu) { [string]$cpu.Name } else { 'Unknown CPU' }
    cpuCores = if ($cpu) { [int]$cpu.NumberOfCores } else { 2 }
    totalRamMb = $totalRamMb
    freeRamMb = $freeRamMb
    pagefileTotalMb = $pfTotalMb
    pagefileFreeMb = $pfFreeMb
    vulkanAvailable = $vulkanOk
    openclAvailable = $openclOk
    llamaServerInstalled = [bool]$llamaPath
    llamaServerPath = $llamaPath
    ollamaInstalled = [bool]$ollamaCmd
    localEngineActive = $localPortActive
    localEnginePort = 8089
    detectedModelFile = $ggufFile
    gpus = $gpus
  }
}

function Ensure-VulkanPortableBridge {
  param($audit)
  if ($audit.llamaServerInstalled -or (-not $AutoBootstrap) -or (-not $audit.vulkanAvailable)) {
    return $audit
  }
  Write-Host "[*] Buscando binario portable llama.cpp Vulkan x64 (sin Python)..." -ForegroundColor Yellow
  try {
    $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/ggml-org/llama.cpp/releases/latest' -Headers @{ 'User-Agent' = 'CognitiveAGI-Rig' } -TimeoutSec 15
    $asset = $release.assets | Where-Object { $_.name -match 'bin-win-vulkan-x64\\.zip$' } | Select-Object -First 1
    if ($asset) {
      $zipPath = Join-Path $BaseDir 'llama-vulkan.zip'
      Write-Host "[*] Descargando $($asset.name) en $BinDir ..." -ForegroundColor Cyan
      Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $zipPath -UseBasicParsing -TimeoutSec 120
      Expand-Archive -Path $zipPath -DestinationPath $BinDir -Force
      Remove-Item -Path $zipPath -Force -ErrorAction SilentlyContinue
      $exe = Get-ChildItem -Path $BinDir -Recurse -Filter 'llama-server.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($exe) {
        $audit.llamaServerInstalled = $true
        $audit.llamaServerPath = $exe.FullName
        Write-Host "[+] llama-server Vulkan instalado en: $($exe.FullName)" -ForegroundColor Green
      }
    }
  } catch {
    Write-Host "[!] Auto-bootstrap Vulkan omitido/offline (el autómata seguirá con puente alternativo): $($_.Exception.Message)" -ForegroundColor DarkYellow
  }
  return $audit
}

function Start-LocalGpuBridgeIfReady {
  param($audit, $decision)
  if ($audit.localEngineActive) { return }
  if (-not $audit.llamaServerInstalled -or -not $audit.llamaServerPath -or -not $audit.detectedModelFile) { return }
  if ($decision.activeBridge -eq 'cpu-safe-audit' -or $decision.llamaArgs.Count -eq 0) { return }

  try {
    $argsList = @('-m', $audit.detectedModelFile) + $decision.llamaArgs
    Write-Host "[+] Iniciando puente Vulkan multi-GPU en 127.0.0.1:8089..." -ForegroundColor Green
    Start-Process -FilePath $audit.llamaServerPath -ArgumentList $argsList -WindowStyle Minimized
    Start-Sleep -Seconds 3
  } catch {
    Write-Host "[!] No se pudo iniciar llama-server local: $($_.Exception.Message)" -ForegroundColor DarkYellow
  }
}

function Send-AuditAndSync {
  $audit = Invoke-HardwareAudit
  $audit = Ensure-VulkanPortableBridge -audit $audit
  $payload = @{
    rigId = $RigId
    rigName = $RigName
    preferredMode = $PreferredMode
    audit = $audit
  } | ConvertTo-Json -Depth 8

  try {
    $resp = Invoke-RestMethod -Uri "$ServerOrigin/api/rig/worker/audit" -Method Post -Headers $Headers -Body $payload -TimeoutSec 20
    if ($resp.success -and $resp.decision) {
      Write-Host "[NUBE] $($resp.decision.summary)" -ForegroundColor Green
      foreach ($rem in $resp.decision.remediations) {
        Write-Host "  -> $rem" -ForegroundColor Yellow
      }
      Start-LocalGpuBridgeIfReady -audit $audit -decision $resp.decision
    }
    return $resp
  } catch {
    Write-Host "[!] Error enviando auditoría a la nube: $($_.Exception.Message)" -ForegroundColor Red
    return $null
  }
}

function Execute-RigJob {
  param($job)
  $jobId = $job.id
  $jobType = $job.type
  Write-Host "[JOB $jobId] Ejecutando tarea: $jobType" -ForegroundColor Cyan

  if ($jobType -eq 'reaudit') {
    $sync = Send-AuditAndSync
    $out = if ($sync -and $sync.decision) { $sync.decision.summary } else { 'Auditoría completada.' }
    return @{ status = 'completed'; output = $out; metrics = @{ reauditedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() } }
  }

  if ($jobType -eq 'bench') {
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $audit = Invoke-HardwareAudit
    $sw.Stop()
    $usableGb = [math]::Round((($audit.gpus | Where-Object { $_.functional } | Measure-Object -Property vramMb -Sum).Sum) / 1024, 2)
    return @{
      status = 'completed'
      output = "Benchmark Puente Rig OK: $usableGb GB VRAM útil, RAM libre $($audit.freeRamMb)/$($audit.totalRamMb) MB, Vulkan=$($audit.vulkanAvailable), Motor8089=$($audit.localEngineActive)"
      metrics = @{ auditMs = $sw.ElapsedMilliseconds; usableVramGb = $usableGb; freeRamMb = $audit.freeRamMb; vulkanAvailable = $audit.vulkanAvailable }
    }
  }

  if ($jobType -eq 'infer') {
    $promptText = [string]$job.prompt
    $sysText = if ($job.systemPrompt) { [string]$job.systemPrompt } else { 'Eres el motor remoto del Rig Minero GPU ejecutando inferencia eficiente.' }
    $maxTok = if ($job.maxTokens) { [int]$job.maxTokens } else { 512 }

    # 1. Prioridad: llama-server Vulkan multi-GPU en 127.0.0.1:8089
    try {
      $body = @{
        messages = @(
          @{ role = 'system'; content = $sysText },
          @{ role = 'user'; content = $promptText }
        )
        max_tokens = $maxTok
        temperature = 0.7
      } | ConvertTo-Json -Depth 6
      $res = Invoke-RestMethod -Uri 'http://127.0.0.1:8089/v1/chat/completions' -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 60
      $text = $res.choices[0].message.content
      if ($text) {
        return @{ status = 'completed'; output = [string]$text; metrics = @{ engine = 'llama-server-vulkan-8089' } }
      }
    } catch {}

    # 2. Fallback automático: Ollama local si está corriendo en 11434
    try {
      $tags = Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -Method Get -TimeoutSec 3
      if ($tags.models -and $tags.models.Count -gt 0) {
        $modelName = $tags.models[0].name
        $oBody = @{ model = $modelName; prompt = $promptText; stream = $false } | ConvertTo-Json -Depth 4
        $oRes = Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/generate' -Method Post -ContentType 'application/json' -Body $oBody -TimeoutSec 60
        if ($oRes.response) {
          return @{ status = 'completed'; output = [string]$oRes.response; metrics = @{ engine = "ollama-$modelName" } }
        }
      }
    } catch {}

    # 3. Fallback honesto: puente conectado pero falta archivo .gguf o driver GPU activo
    $auditNow = Invoke-HardwareAudit
    $usableCount = ($auditNow.gpus | Where-Object { $_.functional }).Count
    return @{
      status = 'completed'
      output = "[Puente Rig Conectado] Hardware auditado ($usableCount GPUs funcionales, Vulkan=$($auditNow.vulkanAvailable)). Para ejecutar inferencia LLM local en GPU coloca un archivo .gguf en '$ModelsDir' o inicia Ollama en este PC."
      metrics = @{ engine = 'standby-bridge'; functionalGpus = $usableCount; freeRamMb = $auditNow.freeRamMb }
    }
  }

  return @{ status = 'error'; error = "Tipo de job desconocido: $jobType" }
}

# Auditoría inicial y bucle principal del autómata
Send-AuditAndSync | Out-Null
Write-Host "[+] Autómata en línea esperando órdenes de la nube (Ctrl+C para detener)..." -ForegroundColor Green

$cycle = 0
while ($true) {
  try {
    $poll = Invoke-RestMethod -Uri "$ServerOrigin/api/rig/worker/poll?rigId=$([uri]::EscapeDataString($RigId))" -Method Get -Headers $Headers -TimeoutSec 15
    if ($poll.hasJob -and $poll.job) {
      $res = Execute-RigJob -job $poll.job
      $resBody = @{
        rigId = $RigId
        jobId = $poll.job.id
        status = $res.status
        output = $res.output
        error = $res.error
        metrics = $res.metrics
      } | ConvertTo-Json -Depth 6
      Invoke-RestMethod -Uri "$ServerOrigin/api/rig/worker/result" -Method Post -Headers $Headers -Body $resBody -TimeoutSec 15 | Out-Null
    }
  } catch {
    $msg = $_.Exception.Message
    if ($msg -match '401|revocado|inválido') {
      Write-Host "[!] Token revocado desde la nube. Deteniendo autómata." -ForegroundColor Red
      break
    }
  }

  $cycle++
  if ($cycle -ge 12) {
    $cycle = 0
    Send-AuditAndSync | Out-Null
  }
  Start-Sleep -Milliseconds 2500
}
`;
}

export function getActiveRigClusterSummary() {
  const now = Date.now();
  const rigs = Array.from(rigSessions.values()).map((rig) => ({
    rigId: rig.rigId,
    name: rig.name,
    isOnline: !rig.revoked && now - rig.lastSeen < RIG_ONLINE_TTL_MS,
    lastSeen: rig.lastSeen,
    preferredMode: rig.preferredMode,
    audit: rig.audit,
    decision: rig.decision,
    pendingCount: rig.pendingJobs.length,
    history: rig.history.slice(-20),
  }));
  const onlineRigs = rigs.filter((r) => r.isOnline);
  const totalUsableVramMb = onlineRigs.reduce((s, r) => s + (r.decision?.usableVramMb || 0), 0);
  return { rigs, onlineCount: onlineRigs.length, totalUsableVramMb };
}

export async function dispatchJobToRig(
  rigId: string,
  jobInput: {
    type: "infer" | "reaudit" | "bench";
    prompt?: string;
    systemPrompt?: string;
    maxTokens?: number;
    waitForResult?: boolean;
    timeoutMs?: number;
  }
): Promise<{ queued: boolean; job?: RigJob; error?: string }> {
  const session = rigSessions.get(rigId);
  if (!session || session.revoked) {
    return { queued: false, error: "Rig no encontrado o revocado." };
  }

  const job: RigJob = {
    id: `rigjob-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    type: jobInput.type,
    prompt: jobInput.prompt,
    systemPrompt: jobInput.systemPrompt,
    maxTokens: jobInput.maxTokens,
    status: "pending",
    createdAt: Date.now(),
  };

  session.pendingJobs.push(job);
  session.history.push(job);
  if (session.history.length > 50) {
    session.history = session.history.slice(-50);
  }

  if (!jobInput.waitForResult) {
    return { queued: true, job };
  }

  const timeoutMs = Math.min(45_000, Math.max(2000, jobInput.timeoutMs || 20_000));
  const completedJob = await new Promise<RigJob>((resolve) => {
    const timer = setTimeout(() => {
      const list = jobWaiters.get(job.id) || [];
      jobWaiters.set(
        job.id,
        list.filter((fn) => fn !== onDone)
      );
      resolve(job);
    }, timeoutMs);

    const onDone = (finished: RigJob) => {
      clearTimeout(timer);
      resolve(finished);
    };

    const existing = jobWaiters.get(job.id) || [];
    existing.push(onDone);
    jobWaiters.set(job.id, existing);
  });

  return { queued: true, job: completedJob };
}

export function registerRigClusterRoutes(app: Express): void {
  // Owner routes (protected by global webLockdownMiddleware owner token)
  app.get("/api/rig/list", (_req: Request, res: Response) => {
    res.json({ success: true, ...getActiveRigClusterSummary() });
  });

  app.post("/api/rig/generate-script", (req: Request, res: Response) => {
    const rigId = sanitizeRigId(req.body?.rigId);
    const rigName = String(req.body?.rigName || "Mining-Rig-6xAMD").trim().slice(0, 80) || "Mining-Rig-6xAMD";
    const preferredModeRaw = String(req.body?.preferredMode || "auto");
    const preferredMode: PreferredRigMode =
      preferredModeRaw === "vulkan-pipeline" ||
      preferredModeRaw === "vulkan-swarm" ||
      preferredModeRaw === "opencl-fallback"
        ? preferredModeRaw
        : "auto";
    const autoBootstrapLlama = req.body?.autoBootstrapLlama !== false;
    const ggufPath = typeof req.body?.ggufPath === "string" ? req.body.ggufPath.trim().slice(0, 300) : "";

    const protocol = (req.headers["x-forwarded-proto"] as string) || req.protocol || "https";
    const host = req.get("host") || "localhost:3000";
    const serverOrigin = `${protocol.split(",")[0].trim()}://${host}`;

    const rigToken = issueRigWorkerToken(rigId);

    const existing = rigSessions.get(rigId);
    const session: MiningRigSession = existing
      ? {
          ...existing,
          name: rigName,
          preferredMode,
          revoked: false,
        }
      : {
          rigId,
          name: rigName,
          preferredMode,
          createdAt: Date.now(),
          lastSeen: 0,
          revoked: false,
          audit: null,
          decision: null,
          pendingJobs: [],
          history: [],
        };
    rigSessions.set(rigId, session);

    const script = generateWindowsRigScript({
      rigId,
      rigName,
      rigToken,
      serverOrigin,
      preferredMode,
      autoBootstrapLlama,
      ggufPath,
    });

    res.json({
      success: true,
      rigId,
      rigName,
      preferredMode,
      serverOrigin,
      script,
    });
  });

  app.post("/api/rig/:rigId/dispatch", async (req: Request, res: Response) => {
    const rigId = sanitizeRigId(req.params.rigId);
    const typeRaw = String(req.body?.type || "infer");
    const type: "infer" | "reaudit" | "bench" =
      typeRaw === "reaudit" || typeRaw === "bench" ? typeRaw : "infer";
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.slice(0, 8000) : undefined;
    const systemPrompt =
      typeof req.body?.systemPrompt === "string" ? req.body.systemPrompt.slice(0, 4000) : undefined;
    const waitForResult = Boolean(req.body?.waitForResult);

    if (type === "infer" && (!prompt || !prompt.trim())) {
      return res.status(400).json({ success: false, error: "Se requiere 'prompt' para inferencia en rig." });
    }

    const result = await dispatchJobToRig(rigId, {
      type,
      prompt,
      systemPrompt,
      maxTokens: typeof req.body?.maxTokens === "number" ? Math.min(2048, Math.max(32, req.body.maxTokens)) : 512,
      waitForResult,
      timeoutMs: typeof req.body?.timeoutMs === "number" ? req.body.timeoutMs : 20_000,
    });

    if (!result.queued) {
      return res.status(404).json({ success: false, error: result.error });
    }

    res.json({ success: true, job: result.job });
  });

  app.post("/api/rig/:rigId/revoke", (req: Request, res: Response) => {
    const rigId = sanitizeRigId(req.params.rigId);
    revokeRigWorkerToken(rigId);
    const session = rigSessions.get(rigId);
    if (session) {
      session.revoked = true;
      session.pendingJobs = [];
    }
    res.json({ success: true, rigId, revoked: true });
  });

  // Scoped Rig Worker endpoints (authenticated strictly by X-Rig-Token)
  app.use("/api/rig/worker", (req: Request, res: Response, next) => {
    const rigTokenHeader = req.headers["x-rig-token"];
    const rigToken = typeof rigTokenHeader === "string" ? rigTokenHeader.trim() : "";
    if (!rigToken) {
      return res.status(401).json({ success: false, error: "Token de Rig Minero requerido." });
    }
    const rigCheck = verifyRigWorkerToken(rigToken);
    if (!rigCheck.valid || !rigCheck.rigId) {
      return res.status(401).json({ success: false, error: "Token de Rig Minero inválido o revocado." });
    }
    (req as any).rigWorker = { verified: true, rigId: rigCheck.rigId };
    next();
  });

  app.post("/api/rig/worker/audit", (req: Request, res: Response) => {
    const rigAuth = (req as any).rigWorker;
    const rigId = sanitizeRigId(rigAuth?.rigId || req.body?.rigId);
    if (!rigAuth?.verified || rigAuth.rigId !== rigId) {
      return res.status(403).json({ success: false, error: "Identidad de rig no coincide con token." });
    }

    const audit = req.body?.audit as RigHardwareAudit | undefined;
    if (!audit || typeof audit !== "object") {
      return res.status(400).json({ success: false, error: "Payload de auditoría inválido." });
    }

    let session = rigSessions.get(rigId);
    if (!session) {
      session = {
        rigId,
        name: String(req.body?.rigName || audit.hostname || rigId).slice(0, 80),
        preferredMode: "auto",
        createdAt: Date.now(),
        lastSeen: Date.now(),
        revoked: false,
        audit: null,
        decision: null,
        pendingJobs: [],
        history: [],
      };
      rigSessions.set(rigId, session);
    }

    if (session.revoked) {
      return res.status(401).json({ success: false, error: "Rig revocado." });
    }

    const preferredModeRaw = String(req.body?.preferredMode || session.preferredMode || "auto");
    const preferredMode: PreferredRigMode =
      preferredModeRaw === "vulkan-pipeline" ||
      preferredModeRaw === "vulkan-swarm" ||
      preferredModeRaw === "opencl-fallback"
        ? preferredModeRaw
        : "auto";

    session.lastSeen = Date.now();
    session.preferredMode = preferredMode;
    session.audit = audit;
    session.decision = evaluateRigHardwareAudit(audit, preferredMode);

    res.json({
      success: true,
      rigId,
      decision: session.decision,
    });
  });

  app.get("/api/rig/worker/poll", (req: Request, res: Response) => {
    const rigAuth = (req as any).rigWorker;
    const rigId = sanitizeRigId(rigAuth?.rigId || (req.query.rigId as string));
    if (!rigAuth?.verified || rigAuth.rigId !== rigId) {
      return res.status(403).json({ hasJob: false, error: "Token de rig inválido." });
    }

    const session = rigSessions.get(rigId);
    if (!session || session.revoked) {
      return res.status(401).json({ hasJob: false, error: "Rig revocado." });
    }

    session.lastSeen = Date.now();
    if (session.pendingJobs.length > 0) {
      const job = session.pendingJobs.shift()!;
      job.status = "executing";
      return res.json({ hasJob: true, job });
    }

    res.json({ hasJob: false });
  });

  app.post("/api/rig/worker/result", (req: Request, res: Response) => {
    const rigAuth = (req as any).rigWorker;
    const rigId = sanitizeRigId(rigAuth?.rigId || req.body?.rigId);
    if (!rigAuth?.verified || rigAuth.rigId !== rigId) {
      return res.status(403).json({ success: false, error: "Token de rig inválido." });
    }

    const session = rigSessions.get(rigId);
    if (!session || session.revoked) {
      return res.status(401).json({ success: false, error: "Rig revocado." });
    }

    const jobId = typeof req.body?.jobId === "string" ? req.body.jobId : "";
    if (!jobId) {
      return res.status(400).json({ success: false, error: "jobId requerido." });
    }

    session.lastSeen = Date.now();
    const job = session.history.find((j) => j.id === jobId);
    if (job) {
      job.status = req.body?.status === "error" ? "error" : "completed";
      job.output = typeof req.body?.output === "string" ? req.body.output : undefined;
      job.error = typeof req.body?.error === "string" ? req.body.error : undefined;
      job.metrics = req.body?.metrics && typeof req.body.metrics === "object" ? req.body.metrics : undefined;
      job.completedAt = Date.now();

      const waiters = jobWaiters.get(jobId);
      if (waiters && waiters.length > 0) {
        jobWaiters.delete(jobId);
        for (const fn of waiters) {
          try {
            fn(job);
          } catch {}
        }
      }
    }

    res.json({ success: true });
  });
}
