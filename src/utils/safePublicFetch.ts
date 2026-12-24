import dns from "dns";
import net from "net";
import { promisify } from "util";

const dnsLookupAsync = promisify(dns.lookup);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (net.isIPv4(clean)) {
    return isPrivateOrReservedIpv4(clean);
  }
  if (net.isIPv6(clean)) {
    if (clean === "::1" || clean === "::") return true;
    if (clean.startsWith("fe80:") || clean.startsWith("fc") || clean.startsWith("fd")) return true;
    if (clean.startsWith("::ffff:")) {
      const mapped = clean.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
    }
    return false;
  }
  return true;
}

export async function assertSafePublicHttpUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || typeof rawUrl !== "string") {
    throw new Error("URL requerida.");
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 1000) {
    throw new Error("URL demasiado larga.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error("URL con formato inválido.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Solo se permiten URLs públicas con protocolo HTTP o HTTPS.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("No se permiten credenciales embebidas en la URL.");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error("Acceso bloqueado a hosts locales o internos.");
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error("Acceso bloqueado a direcciones IP privadas o reservadas.");
    }
    return parsed;
  }

  try {
    const resolved = await dnsLookupAsync(hostname, { all: true });
    if (!resolved || resolved.length === 0) {
      throw new Error("No se pudo resolver el host.");
    }
    for (const record of resolved) {
      if (isPrivateOrReservedIp(record.address)) {
        throw new Error("El destino resuelve a una dirección IP privada o de red interna.");
      }
    }
  } catch (err: any) {
    if (err?.message?.includes("privada") || err?.message?.includes("bloqueado")) {
      throw err;
    }
    throw new Error(`No se pudo verificar DNS público para ${hostname}.`);
  }

  return parsed;
}

export async function safePublicFetchText(
  rawUrl: string,
  options?: { timeoutMs?: number; maxBytes?: number; accept?: string }
): Promise<{ url: string; status: number; contentType: string; text: string }> {
  const safeUrl = await assertSafePublicHttpUrl(rawUrl);
  const timeoutMs = options?.timeoutMs ?? 5500;
  const maxBytes = options?.maxBytes ?? 1_500_000;

  const res = await fetch(safeUrl.toString(), {
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
    headers: {
      "User-Agent": "CognitiveAGI-ResearchBot/7.1 (+https://github.com)",
      ...(options?.accept ? { Accept: options.accept } : {})
    }
  });

  // Verify final redirected URL is still public
  if (res.url && res.url !== safeUrl.toString()) {
    await assertSafePublicHttpUrl(res.url);
  }

  const contentType = res.headers.get("content-type") || "";
  const rawText = await res.text();
  const capped = rawText.length > maxBytes ? rawText.slice(0, maxBytes) : rawText;

  return {
    url: res.url || safeUrl.toString(),
    status: res.status,
    contentType,
    text: capped
  };
}
