import { execFile } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";

const GENESIS = "0".repeat(64);
const AUDIT_FILE = path.resolve(
  process.env.FSS_AUDIT_FILE || path.join(process.cwd(), "data", "axioma_auditoria.jsonl")
);
const AXIOMA_GOV_PATH = path.resolve(process.cwd(), "native", "axioma.py");
const GOVERNANCE_HOME = path.resolve(process.env.AXIOMA_GOV_HOME || "/tmp/axioma_governance");
const ANCHOR_EVERY = Math.max(0, parseInt(process.env.FSS_ANCLAR_CADA || "25", 10) || 25);

export interface AuditChainEvent {
  n: number;
  ts: string;
  tipo: string;
  actor: string;
  datos: Record<string, unknown>;
  prev: string;
  hash: string;
}

export interface AuditChainVerification {
  ok: boolean;
  n: number;
  headHash: string;
  mensaje: string;
  filePath: string;
}

function sha256Hex(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

/**
 * JSON canónico: claves ordenadas y sin espacios (idéntico a native/axioma.py y auditoria.js).
 * No permite decimales en datos porque su representación textual difiere entre lenguajes.
 */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") {
    if (typeof v === "number" && !Number.isInteger(v)) {
      throw new Error("auditoría: los decimales no están permitidos en datos (usa enteros o texto)");
    }
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) {
    return "[" + v.map(canonicalJson).join(",") + "]";
  }
  const obj = v as Record<string, unknown>;
  return (
    "{" +
    Object.keys(obj)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k]))
      .join(",") +
    "}"
  );
}

class AxiomaAuditChain {
  private estado: { n: number; hash: string; tam: number } | null = null;

  private readLines(): string[] {
    if (!fs.existsSync(AUDIT_FILE)) return [];
    return fs
      .readFileSync(AUDIT_FILE, "utf8")
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
  }

  private loadState(): { n: number; hash: string; tam: number } {
    const tam = fs.existsSync(AUDIT_FILE) ? fs.statSync(AUDIT_FILE).size : 0;
    if (this.estado && this.estado.tam === tam) {
      return this.estado;
    }
    const lines = this.readLines();
    let ult: AuditChainEvent | null = null;
    if (lines.length > 0) {
      try {
        ult = JSON.parse(lines[lines.length - 1]) as AuditChainEvent;
      } catch {
        ult = null;
      }
    }
    this.estado = {
      n: ult ? ult.n : 0,
      hash: ult ? ult.hash : GENESIS,
      tam,
    };
    return this.estado;
  }

  public registrar(tipo: string, actor: string, datos: Record<string, unknown> = {}): AuditChainEvent {
    const st = this.loadState();
    const bodyWithoutHash = {
      n: st.n + 1,
      ts: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
      tipo,
      actor,
      datos,
      prev: st.hash,
    };
    const hash = sha256Hex(canonicalJson(bodyWithoutHash));
    const fullEvent: AuditChainEvent = { ...bodyWithoutHash, hash };

    fs.mkdirSync(path.dirname(AUDIT_FILE), { recursive: true });
    const fd = fs.openSync(AUDIT_FILE, "a");
    try {
      fs.writeSync(fd, canonicalJson(fullEvent) + "\n");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    this.estado = {
      n: fullEvent.n,
      hash: fullEvent.hash,
      tam: fs.statSync(AUDIT_FILE).size,
    };
    if (ANCHOR_EVERY > 0 && fullEvent.n % ANCHOR_EVERY === 0) {
      this.anclar();
    }
    return fullEvent;
  }

  public cabeza(): { n: number; hash: string } {
    const st = this.loadState();
    return { n: st.n, hash: st.hash };
  }

  public leerEventos(limit?: number): AuditChainEvent[] {
    const lines = this.readLines();
    const slice = typeof limit === "number" && limit > 0 ? lines.slice(-limit) : lines;
    return slice.map((l) => JSON.parse(l) as AuditChainEvent);
  }

  public verificarCadena(): AuditChainVerification {
    let prev = GENESIS;
    let n = 0;
    let eventos: AuditChainEvent[];
    try {
      eventos = this.leerEventos();
    } catch (e: any) {
      return {
        ok: false,
        n: 0,
        headHash: GENESIS,
        mensaje: "línea ilegible: " + (e?.message || String(e)),
        filePath: AUDIT_FILE,
      };
    }

    for (const ev of eventos) {
      const { hash, ...sinHash } = ev;
      if (ev.n !== n + 1) {
        return {
          ok: false,
          n,
          headHash: prev,
          mensaje: `salto de numeración en #${n + 1}`,
          filePath: AUDIT_FILE,
        };
      }
      if (ev.prev !== prev) {
        return {
          ok: false,
          n,
          headHash: prev,
          mensaje: `cadena rota en #${ev.n}`,
          filePath: AUDIT_FILE,
        };
      }
      if (sha256Hex(canonicalJson(sinHash)) !== hash) {
        return {
          ok: false,
          n,
          headHash: prev,
          mensaje: `contenido alterado en #${ev.n}`,
          filePath: AUDIT_FILE,
        };
      }
      prev = hash;
      n = ev.n;
    }

    return {
      ok: true,
      n,
      headHash: prev,
      mensaje: n === 0 ? "cadena iniciada (vacía)" : "cadena íntegra",
      filePath: AUDIT_FILE,
    };
  }

  public anclar(): string {
    const head = this.cabeza();
    const nota = `ancla_fss n=${head.n} hash=${head.hash}`;
    try {
      fs.mkdirSync(GOVERNANCE_HOME, { recursive: true });
      const runAnchor = () => {
        execFile(
          "python3",
          [AXIOMA_GOV_PATH, "memoria", "agregar", nota],
          {
            cwd: process.cwd(),
            env: { ...process.env, AXIOMA_HOME: GOVERNANCE_HOME },
            timeout: 15_000,
          },
          () => {}
        );
      };
      if (!fs.existsSync(path.join(GOVERNANCE_HOME, "mision.json"))) {
        execFile(
          "python3",
          [AXIOMA_GOV_PATH, "init"],
          {
            cwd: process.cwd(),
            env: { ...process.env, AXIOMA_HOME: GOVERNANCE_HOME },
            timeout: 15_000,
          },
          () => runAnchor()
        );
      } else {
        runAnchor();
      }
    } catch {
      // non-fatal best-effort secondary anchor
    }
    return nota;
  }
}

export const axiomaAuditChain = new AxiomaAuditChain();
