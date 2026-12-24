// QNSS FSS — Cadena de auditoría (append-only, encadenada por hashes)
// Mismo formato que axioma.py: se puede verificar con "axioma memoria verificar"-compatible.
// Cada línea: {n, ts, tipo, actor, datos, prev, hash}; hash = sha256(JSON canónico sin 'hash').
// Regla: en 'datos' solo texto, enteros, listas y objetos (nada de decimales: difieren entre lenguajes).
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';

const GENESIS = '0'.repeat(64);
const RUTA = process.env.FSS_AUDIT_FILE || path.join(os.homedir(), '.qnss-fss', 'auditoria.jsonl');
const AXIOMA_BIN = process.env.FSS_AXIOMA_BIN || 'axioma';
const ANCLAR_CADA = parseInt(process.env.FSS_ANCLAR_CADA || '25', 10);

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

/** JSON canónico: claves ordenadas, sin espacios (idéntico a axioma.py). */
export function canon(v) {
  if (v === null || typeof v !== 'object') {
    if (typeof v === 'number' && !Number.isInteger(v)) {
      throw new Error('auditoría: los decimales no están permitidos en datos');
    }
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}

let estado = null; // { n, hash, tam }

function leerLineas() {
  if (!fs.existsSync(RUTA)) return [];
  return fs.readFileSync(RUTA, 'utf8').split('\n').filter((l) => l.trim());
}

function cargarEstado() {
  const tam = fs.existsSync(RUTA) ? fs.statSync(RUTA).size : 0;
  if (estado && estado.tam === tam) return estado; // nadie más escribió
  const lineas = leerLineas();
  const ult = lineas.length ? JSON.parse(lineas[lineas.length - 1]) : null;
  estado = { n: ult ? ult.n : 0, hash: ult ? ult.hash : GENESIS, tam };
  return estado;
}

export function registrar(tipo, actor, datos = {}) {
  const e = cargarEstado();
  const cuerpo = {
    n: e.n + 1,
    ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    tipo, actor, datos, prev: e.hash,
  };
  cuerpo.hash = sha(canon(cuerpo));
  fs.mkdirSync(path.dirname(RUTA), { recursive: true });
  const fd = fs.openSync(RUTA, 'a');
  try {
    fs.writeSync(fd, canon(cuerpo) + '\n');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  estado = { n: cuerpo.n, hash: cuerpo.hash, tam: fs.statSync(RUTA).size };
  if (ANCLAR_CADA > 0 && cuerpo.n % ANCLAR_CADA === 0) anclar();
  return cuerpo;
}

export function cabeza() {
  const e = cargarEstado();
  return { n: e.n, hash: e.hash };
}

export function leerEventos() {
  return leerLineas().map((l) => JSON.parse(l));
}

/** Recalcula toda la cadena. */
export function verificarCadena() {
  let prev = GENESIS;
  let n = 0;
  let eventos;
  try {
    eventos = leerEventos();
  } catch (e) {
    return { ok: false, n: 0, mensaje: 'línea ilegible: ' + e.message };
  }
  for (const e of eventos) {
    const { hash, ...sin } = e;
    if (e.n !== n + 1) return { ok: false, n, mensaje: `salto de numeración en #${n + 1}` };
    if (e.prev !== prev) return { ok: false, n, mensaje: `cadena rota en #${e.n}` };
    if (sha(canon(sin)) !== hash) return { ok: false, n, mensaje: `contenido alterado en #${e.n}` };
    prev = hash;
    n = e.n;
  }
  return { ok: true, n, mensaje: 'cadena íntegra' };
}

/**
 * Ancla la cabeza de ESTA cadena dentro de la cadena de axioma.py (otra cadena, otro archivo).
 * Así no se puede reescribir el historial del FSS sin romper también la cadena de axioma.
 */
export function anclar() {
  const c = cabeza();
  const nota = `ancla_fss n=${c.n} hash=${c.hash}`;
  execFile(AXIOMA_BIN, ['memoria', 'agregar', nota], { timeout: 30000 }, () => {});
  return nota;
}
