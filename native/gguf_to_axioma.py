#!/usr/bin/env python3
"""
gguf_to_axioma.py — Conversor real GGUF (v2/v3) -> Formato AXIOMA-QNSS Core v1.0
Puro Python stdlib (cero dependencias externas: funciona en Linux, Termux y macOS).

Cambios respecto a la version pegada:
  - bos=-1 si el GGUF declara add_bos_token=false (Qwen2/2.5 no usan BOS).
  - Progreso por capa en pantalla (la conversion en Python puro es lenta).

Soporta tensores: F32 (0), F16 (1), Q4_0 (2), Q5_0 (6), Q8_0 (8),
Q4_K (12), Q5_K (13), Q6_K (14), BF16 (30).

Uso:
  python3 gguf_to_axioma.py --gguf modelo.gguf --out ~/axioma_qwen
  python3 gguf_to_axioma.py --inspect modelo.gguf
  python3 gguf_to_axioma.py --make-test-gguf /tmp/test_model.gguf
"""
import argparse
import collections
import json
import os
import random
import struct
import sys
import time
from typing import Any, BinaryIO, Dict, List, Tuple

# Tipos de metadata GGUF
GGUF_TYPE_UINT8   = 0
GGUF_TYPE_INT8    = 1
GGUF_TYPE_UINT16  = 2
GGUF_TYPE_INT16   = 3
GGUF_TYPE_UINT32  = 4
GGUF_TYPE_INT32   = 5
GGUF_TYPE_FLOAT32 = 6
GGUF_TYPE_BOOL    = 7
GGUF_TYPE_STRING  = 8
GGUF_TYPE_ARRAY   = 9
GGUF_TYPE_UINT64  = 10
GGUF_TYPE_INT64   = 11
GGUF_TYPE_FLOAT64 = 12

# Tipos de tensor GGML
GGML_TYPE_F32  = 0
GGML_TYPE_F16  = 1
GGML_TYPE_Q4_0 = 2
GGML_TYPE_Q5_0 = 6
GGML_TYPE_Q8_0 = 8
GGML_TYPE_Q4_K = 12
GGML_TYPE_Q5_K = 13
GGML_TYPE_Q6_K = 14
GGML_TYPE_BF16 = 30

GGML_TYPE_NAMES = {0: "F32", 1: "F16", 2: "Q4_0", 3: "Q4_1", 6: "Q5_0", 7: "Q5_1",
                   8: "Q8_0", 10: "Q2_K", 11: "Q3_K", 12: "Q4_K", 13: "Q5_K",
                   14: "Q6_K", 30: "BF16"}

GGML_BLOCK_INFO: Dict[int, Tuple[int, int]] = {
    GGML_TYPE_F32:  (1, 4),
    GGML_TYPE_F16:  (1, 2),
    GGML_TYPE_Q4_0: (32, 18),
    GGML_TYPE_Q5_0: (32, 22),
    GGML_TYPE_Q8_0: (32, 34),
    GGML_TYPE_Q4_K: (256, 144),
    GGML_TYPE_Q5_K: (256, 176),
    GGML_TYPE_Q6_K: (256, 210),
    GGML_TYPE_BF16: (1, 2),
}


def read_u8(f: BinaryIO) -> int: return struct.unpack("<B", f.read(1))[0]
def read_i8(f: BinaryIO) -> int: return struct.unpack("<b", f.read(1))[0]
def read_u16(f: BinaryIO) -> int: return struct.unpack("<H", f.read(2))[0]
def read_i16(f: BinaryIO) -> int: return struct.unpack("<h", f.read(2))[0]
def read_u32(f: BinaryIO) -> int: return struct.unpack("<I", f.read(4))[0]
def read_i32(f: BinaryIO) -> int: return struct.unpack("<i", f.read(4))[0]
def read_u64(f: BinaryIO) -> int: return struct.unpack("<Q", f.read(8))[0]
def read_i64(f: BinaryIO) -> int: return struct.unpack("<q", f.read(8))[0]
def read_f32(f: BinaryIO) -> float: return struct.unpack("<f", f.read(4))[0]
def read_f64(f: BinaryIO) -> float: return struct.unpack("<d", f.read(8))[0]


def read_str(f: BinaryIO) -> str:
    n = read_u64(f)
    return f.read(n).decode("utf-8", errors="replace")


def read_kv_val(f: BinaryIO, vtype: int) -> Any:
    if vtype == GGUF_TYPE_UINT8: return read_u8(f)
    if vtype == GGUF_TYPE_INT8: return read_i8(f)
    if vtype == GGUF_TYPE_UINT16: return read_u16(f)
    if vtype == GGUF_TYPE_INT16: return read_i16(f)
    if vtype == GGUF_TYPE_UINT32: return read_u32(f)
    if vtype == GGUF_TYPE_INT32: return read_i32(f)
    if vtype == GGUF_TYPE_FLOAT32: return read_f32(f)
    if vtype == GGUF_TYPE_BOOL: return read_u8(f) != 0
    if vtype == GGUF_TYPE_STRING: return read_str(f)
    if vtype == GGUF_TYPE_UINT64: return read_u64(f)
    if vtype == GGUF_TYPE_INT64: return read_i64(f)
    if vtype == GGUF_TYPE_FLOAT64: return read_f64(f)
    if vtype == GGUF_TYPE_ARRAY:
        elem_type = read_u32(f)
        count = read_u64(f)
        return [read_kv_val(f, elem_type) for _ in range(count)]
    raise ValueError(f"Tipo de metadata GGUF no soportado: {vtype}")


def parse_gguf(f: BinaryIO):
    magic = f.read(4)
    if magic != b"GGUF":
        raise ValueError(f"Archivo inválido: cabecera {magic!r} != b'GGUF'")
    version = read_u32(f)
    if version not in (2, 3):
        raise ValueError(f"Versión GGUF no soportada: {version} (se esperaba 2 o 3)")
    tensor_count = read_u64(f)
    kv_count = read_u64(f)

    meta: Dict[str, Any] = {}
    for _ in range(kv_count):
        k = read_str(f)
        t = read_u32(f)
        meta[k] = read_kv_val(f, t)

    tensors: Dict[str, Dict[str, Any]] = {}
    for _ in range(tensor_count):
        name = read_str(f)
        n_dims = read_u32(f)
        dims = [read_u64(f) for _ in range(n_dims)]
        ggml_type = read_u32(f)
        rel_offset = read_u64(f)
        tensors[name] = {
            "name": name,
            "dims": dims,  # GGML: dims[0] = cols (contiguo), dims[1] = rows
            "type": ggml_type,
            "offset": rel_offset,
        }

    align = int(meta.get("general.alignment", 32))
    pos = f.tell()
    data_start = ((pos + align - 1) // align) * align
    return version, meta, tensors, data_start


def inspect_gguf(path: str) -> None:
    """Resumen rapido: arquitectura, BOS/EOS, dimensiones y tipos de tensor."""
    with open(path, "rb") as f:
        version, meta, tensors, _ = parse_gguf(f)
    arch = str(meta.get("general.architecture", "?"))
    print(f"GGUF v{version} arch={arch} name={meta.get('general.name')}")
    for k in ("block_count", "embedding_length", "attention.head_count",
              "attention.head_count_kv", "feed_forward_length", "context_length",
              "rope.freq_base", "attention.layer_norm_rms_epsilon"):
        print(f"  {arch}.{k} = {meta.get(f'{arch}.{k}')}")
    for k in ("tokenizer.ggml.model", "tokenizer.ggml.add_bos_token",
              "tokenizer.ggml.bos_token_id", "tokenizer.ggml.eos_token_id"):
        print(f"  {k} = {meta.get(k)}")
    toks = meta.get("tokenizer.ggml.tokens", [])
    print(f"  vocab = {len(toks)}")
    print("  tensores por tipo:")
    cnt = collections.Counter(t["type"] for t in tensors.values())
    for ty, n in sorted(cnt.items()):
        soportado = "ok" if ty in GGML_BLOCK_INFO else "NO SOPORTADO"
        print(f"    {GGML_TYPE_NAMES.get(ty, ty)} ({ty}): {n}  [{soportado}]")
    print("  tiene output.weight:", "output.weight" in tensors,
          "(si es False, el modelo comparte embedding y salida)")


def gpt2_bytes_to_unicode_inverse() -> Dict[str, int]:
    """Mapa inverso del codificador BPE de GPT-2 / Qwen2 / Llama-3 (Ġ -> ' ', Ċ -> '\\n', etc.)."""
    bs = (
        list(range(ord("!"), ord("~") + 1))
        + list(range(ord("¡"), ord("¬") + 1))
        + list(range(ord("®"), ord("ÿ") + 1))
    )
    cs = list(bs)
    n = 0
    for b in range(256):
        if b not in bs:
            bs.append(b)
            cs.append(256 + n)
            n += 1
    return {chr(c): b for b, c in zip(bs, cs)}


GPT2_CHAR_TO_BYTE = gpt2_bytes_to_unicode_inverse()


def decode_vocab_token(tok: str, tok_model: str) -> bytes:
    """Normaliza un token GGUF (SentencePiece '▁' o GPT-2 BPE 'Ġ'/'Ċ') a bytes UTF-8 reales."""
    if len(tok) == 6 and tok.startswith("<0x") and tok.endswith(">"):
        try:
            return bytes([int(tok[3:5], 16)])
        except ValueError:
            pass
    if tok_model in ("gpt2", "bpe"):
        out = bytearray()
        all_mapped = all(ch in GPT2_CHAR_TO_BYTE for ch in tok)
        if all_mapped and len(tok) > 0:
            for ch in tok:
                out.append(GPT2_CHAR_TO_BYTE[ch])
            return bytes(out)
    # SentencePiece (Llama/TinyLlama/Mistral): '▁' (U+2581) representa espacio ASCII
    return tok.replace("\u2581", " ").encode("utf-8")


def quantize_row_q4(row: List[float], out_buf: bytearray) -> None:
    """Cuantiza una fila de múltiplos de 32 floats al layout Q4Blk de AXIOMA-QNSS (4B f32 d + 16B qs)."""
    n = len(row)
    for b in range(0, n, 32):
        xb = row[b : b + 32]
        amax = max((abs(v) for v in xb), default=0.0)
        d = amax / 7.0
        inv_d = (1.0 / d) if d != 0.0 else 0.0
        out_buf.extend(struct.pack("<f", d))
        qs = bytearray(16)
        for j in range(16):
            lo = int(round(xb[j] * inv_d)) + 8
            hi = int(round(xb[j + 16] * inv_d)) + 8
            if lo < 0: lo = 0
            elif lo > 15: lo = 15
            if hi < 0: hi = 0
            elif hi > 15: hi = 15
            qs[j] = lo | (hi << 4)
        out_buf.extend(qs)


def get_scale_min_k4(j: int, q: bytes) -> Tuple[int, int]:
    if j < 4:
        return (q[j] & 63), (q[j + 4] & 63)
    return (
        (q[j + 4] & 0x0F) | ((q[j - 4] >> 6) << 4),
        (q[j + 4] >> 4) | ((q[j] >> 6) << 4),
    )


def decode_row_to_floats(raw: bytes, ggml_type: int, cols: int) -> List[float]:
    if ggml_type == GGML_TYPE_F32:
        return list(struct.unpack(f"<{cols}f", raw))
    if ggml_type == GGML_TYPE_F16:
        return list(struct.unpack(f"<{cols}e", raw))
    if ggml_type == GGML_TYPE_BF16:
        out = [0.0] * cols
        for i in range(cols):
            out[i] = struct.unpack("<f", b"\x00\x00" + raw[i * 2 : i * 2 + 2])[0]
        return out
    if ggml_type == GGML_TYPE_Q4_0:
        out = [0.0] * cols
        nb = cols // 32
        for b in range(nb):
            off = b * 18
            d = struct.unpack("<e", raw[off : off + 2])[0]
            qs = raw[off + 2 : off + 18]
            base = b * 32
            for j in range(16):
                q = qs[j]
                out[base + j] = ((q & 0x0F) - 8) * d
                out[base + j + 16] = ((q >> 4) - 8) * d
        return out
    if ggml_type == GGML_TYPE_Q5_0:
        out = [0.0] * cols
        nb = cols // 32
        for b in range(nb):
            off = b * 22
            d = struct.unpack("<e", raw[off : off + 2])[0]
            qh = struct.unpack("<I", raw[off + 2 : off + 6])[0]
            qs = raw[off + 6 : off + 22]
            base = b * 32
            for j in range(16):
                xh0 = ((qh >> j) & 1) << 4
                xh1 = ((qh >> (j + 16)) & 1) << 4
                q = qs[j]
                out[base + j] = (((q & 0x0F) | xh0) - 16) * d
                out[base + j + 16] = (((q >> 4) | xh1) - 16) * d
        return out
    if ggml_type == GGML_TYPE_Q8_0:
        out = [0.0] * cols
        nb = cols // 32
        for b in range(nb):
            off = b * 34
            d = struct.unpack("<e", raw[off : off + 2])[0]
            qs = struct.unpack("<32b", raw[off + 2 : off + 34])
            base = b * 32
            for j in range(32):
                out[base + j] = qs[j] * d
        return out
    if ggml_type == GGML_TYPE_Q4_K:
        out = [0.0] * cols
        nb = cols // 256
        for b in range(nb):
            off = b * 144
            d = struct.unpack("<e", raw[off : off + 2])[0]
            dmin = struct.unpack("<e", raw[off + 2 : off + 4])[0]
            scales = raw[off + 4 : off + 16]
            qs = raw[off + 16 : off + 144]
            y_base = b * 256
            is_idx = 0
            q_off = 0
            for _ in range(4):  # 4 bloques de 64
                sc1, m1 = get_scale_min_k4(is_idx, scales)
                sc2, m2 = get_scale_min_k4(is_idx + 1, scales)
                d1, min1 = d * sc1, dmin * m1
                d2, min2 = d * sc2, dmin * m2
                for l in range(32):
                    byte = qs[q_off + l]
                    out[y_base + l] = d1 * (byte & 0x0F) - min1
                    out[y_base + 32 + l] = d2 * (byte >> 4) - min2
                y_base += 64
                q_off += 32
                is_idx += 2
        return out
    if ggml_type == GGML_TYPE_Q5_K:
        out = [0.0] * cols
        nb = cols // 256
        for b in range(nb):
            off = b * 176
            d = struct.unpack("<e", raw[off : off + 2])[0]
            dmin = struct.unpack("<e", raw[off + 2 : off + 4])[0]
            scales = raw[off + 4 : off + 16]
            qh = raw[off + 16 : off + 48]
            qs = raw[off + 48 : off + 176]
            y_base = b * 256
            is_idx = 0
            q_off = 0
            u1, u2 = 1, 2
            for _ in range(4):
                sc1, m1 = get_scale_min_k4(is_idx, scales)
                sc2, m2 = get_scale_min_k4(is_idx + 1, scales)
                d1, min1 = d * sc1, dmin * m1
                d2, min2 = d * sc2, dmin * m2
                for l in range(32):
                    byte = qs[q_off + l]
                    h1 = 16 if (qh[l] & u1) else 0
                    h2 = 16 if (qh[l] & u2) else 0
                    out[y_base + l] = d1 * ((byte & 0x0F) + h1) - min1
                    out[y_base + 32 + l] = d2 * ((byte >> 4) + h2) - min2
                y_base += 64
                q_off += 32
                is_idx += 2
                u1 <<= 2
                u2 <<= 2
        return out
    if ggml_type == GGML_TYPE_Q6_K:
        out = [0.0] * cols
        nb = cols // 256
        for b in range(nb):
            off = b * 210
            ql_all = raw[off : off + 128]
            qh_all = raw[off + 128 : off + 192]
            sc_all = struct.unpack("<16b", raw[off + 192 : off + 208])
            d = struct.unpack("<e", raw[off + 208 : off + 210])[0]
            for half in range(2):
                ql = ql_all[half * 64 : (half + 1) * 64]
                qh = qh_all[half * 32 : (half + 1) * 32]
                sc = sc_all[half * 8 : (half + 1) * 8]
                y_base = b * 256 + half * 128
                for l in range(32):
                    is_idx = l // 16
                    q1 = ((ql[l] & 0x0F) | (((qh[l] >> 0) & 3) << 4)) - 32
                    q2 = ((ql[l + 32] & 0x0F) | (((qh[l] >> 2) & 3) << 4)) - 32
                    q3 = ((ql[l] >> 4) | (((qh[l] >> 4) & 3) << 4)) - 32
                    q4 = ((ql[l + 32] >> 4) | (((qh[l] >> 6) & 3) << 4)) - 32
                    out[y_base + l]      = d * sc[is_idx + 0] * q1
                    out[y_base + l + 32] = d * sc[is_idx + 2] * q2
                    out[y_base + l + 64] = d * sc[is_idx + 4] * q3
                    out[y_base + l + 96] = d * sc[is_idx + 6] * q4
        return out
    raise ValueError(f"Tipo de tensor GGML no soportado: {ggml_type} "
                     f"({GGML_TYPE_NAMES.get(ggml_type, '?')})")


def read_tensor_as_f32(f: BinaryIO, data_start: int, info: Dict[str, Any]) -> List[float]:
    dims = info["dims"]
    total = 1
    for d in dims:
        total *= int(d)
    ggml_type = info["type"]
    if ggml_type not in GGML_BLOCK_INFO:
        raise ValueError(f"Tipo de tensor no soportado en {info['name']}: "
                         f"{GGML_TYPE_NAMES.get(ggml_type, ggml_type)}")
    blk_sz, blk_bytes = GGML_BLOCK_INFO[ggml_type]
    n_bytes = (total // blk_sz) * blk_bytes
    f.seek(data_start + info["offset"])
    raw = f.read(n_bytes)
    if len(raw) != n_bytes:
        raise EOFError(f"Lectura incompleta para tensor {info['name']}")
    return decode_row_to_floats(raw, ggml_type, total)


def write_tensor_as_q4_file(
    f_in: BinaryIO,
    data_start: int,
    info: Dict[str, Any],
    out_file: BinaryIO,
) -> None:
    dims = info["dims"]
    cols = int(dims[0])
    rows = int(dims[1]) if len(dims) > 1 else 1
    if cols % 32 != 0:
        raise ValueError(f"Tensor {info['name']} tiene cols={cols}, no múltiplo de 32")

    ggml_type = info["type"]
    if ggml_type not in GGML_BLOCK_INFO:
        raise ValueError(f"Tipo de tensor no soportado en {info['name']}: "
                         f"{GGML_TYPE_NAMES.get(ggml_type, ggml_type)}")
    blk_sz, blk_bytes = GGML_BLOCK_INFO[ggml_type]
    row_raw_bytes = (cols // blk_sz) * blk_bytes
    f_in.seek(data_start + info["offset"])

    # Vía rápida Q4_0 -> Q4Blk sin pérdida de cuantización
    if ggml_type == GGML_TYPE_Q4_0:
        nb = cols // 32
        for _ in range(rows):
            raw_row = f_in.read(row_raw_bytes)
            buf = bytearray(nb * 20)
            for b in range(nb):
                src_off = b * 18
                dst_off = b * 20
                d_f32 = struct.unpack("<e", raw_row[src_off : src_off + 2])[0]
                struct.pack_into("<f", buf, dst_off, d_f32)
                buf[dst_off + 4 : dst_off + 20] = raw_row[src_off + 2 : src_off + 18]
            out_file.write(buf)
        return

    for _ in range(rows):
        raw_row = f_in.read(row_raw_bytes)
        floats = decode_row_to_floats(raw_row, ggml_type, cols)
        buf = bytearray()
        quantize_row_q4(floats, buf)
        out_file.write(buf)


def write_tensor_as_q4_bytes(f_in: BinaryIO, data_start: int, info: Dict[str, Any], out_buf: bytearray) -> None:
    dims = info["dims"]
    cols = int(dims[0])
    rows = int(dims[1]) if len(dims) > 1 else 1
    if cols % 32 != 0:
        raise ValueError(f"Tensor {info['name']} tiene cols={cols}, no múltiplo de 32")
    ggml_type = info["type"]
    if ggml_type not in GGML_BLOCK_INFO:
        raise ValueError(f"Tipo de tensor no soportado en {info['name']}: "
                         f"{GGML_TYPE_NAMES.get(ggml_type, ggml_type)}")
    blk_sz, blk_bytes = GGML_BLOCK_INFO[ggml_type]
    row_raw_bytes = (cols // blk_sz) * blk_bytes
    f_in.seek(data_start + info["offset"])

    if ggml_type == GGML_TYPE_Q4_0:
        nb = cols // 32
        for _ in range(rows):
            raw_row = f_in.read(row_raw_bytes)
            for b in range(nb):
                src_off = b * 18
                d_f32 = struct.unpack("<e", raw_row[src_off : src_off + 2])[0]
                out_buf.extend(struct.pack("<f", d_f32))
                out_buf.extend(raw_row[src_off + 2 : src_off + 18])
        return

    for _ in range(rows):
        raw_row = f_in.read(row_raw_bytes)
        floats = decode_row_to_floats(raw_row, ggml_type, cols)
        quantize_row_q4(floats, out_buf)


def convert_gguf_to_axioma(gguf_path: str, out_dir: str, ctx_override: int = 0) -> Dict[str, Any]:
    os.makedirs(out_dir, exist_ok=True)
    t_start = time.time()
    with open(gguf_path, "rb") as f:
        version, meta, tensors, data_start = parse_gguf(f)

        arch = str(meta.get("general.architecture", "llama")).lower()
        n_layers = int(meta.get(f"{arch}.block_count", 0))
        d_model = int(meta.get(f"{arch}.embedding_length", 0))
        n_heads = int(meta.get(f"{arch}.attention.head_count", 0))
        n_kv_heads = int(meta.get(f"{arch}.attention.head_count_kv", n_heads))
        d_ff = int(meta.get(f"{arch}.feed_forward_length", 0))
        ctx = int(ctx_override or min(2048, int(meta.get(f"{arch}.context_length", 512))))
        rope_theta = float(meta.get(f"{arch}.rope.freq_base", 10000.0))
        rms_eps = float(meta.get(f"{arch}.attention.layer_norm_rms_epsilon", 1e-6))

        tokens = meta.get("tokenizer.ggml.tokens", [])
        vocab = len(tokens) if tokens else int(tensors["token_embd.weight"]["dims"][1])
        head_dim = int(meta.get(f"{arch}.attention.key_length", d_model // max(1, n_heads)))
        # Qwen2/2.5 declaran add_bos_token=false: sin BOS (-1) el motor no antepone nada.
        add_bos = bool(meta.get("tokenizer.ggml.add_bos_token", True))
        bos_id = int(meta.get("tokenizer.ggml.bos_token_id", 1)) if add_bos else -1
        eos_id = int(meta.get("tokenizer.ggml.eos_token_id", 2))
        eos2_id = -1
        for candidate_eos in ("<|endoftext|>", "<|im_end|>", "<|eot_id|>"):
            if candidate_eos in tokens:
                idx = tokens.index(candidate_eos)
                if idx != eos_id:
                    eos2_id = idx
                    break
        tok_model = str(meta.get("tokenizer.ggml.model", "llama")).lower()
        rope_neox = 1 if arch in ("qwen2", "qwen3", "gemma", "gemma2", "phi2", "phi3", "gptneox", "starcoder2") else 0

        if not (n_layers and d_model and n_heads and d_ff):
            raise ValueError(f"Metadata incompleta en GGUF para arch={arch}")

        print(f"[conv] arch={arch} capas={n_layers} d={d_model} heads={n_heads}/{n_kv_heads} "
              f"ff={d_ff} vocab={vocab} bos={bos_id} eos={eos_id} eos2={eos2_id} neox={rope_neox}", flush=True)

        # 1. Config del modelo para Engine::load()
        cfg_lines = [
            f"n_layers={n_layers}",
            f"d_model={d_model}",
            f"n_heads={n_heads}",
            f"n_kv_heads={n_kv_heads}",
            f"head_dim={head_dim}",
            f"d_ff={d_ff}",
            f"vocab={vocab}",
            f"ctx={ctx}",
            f"bos={bos_id}",
            f"eos={eos_id}",
            f"eos2={eos2_id}",
            f"rope_theta={rope_theta}",
            f"rms_eps={rms_eps}",
            f"rope_neox={rope_neox}",
            f"arch={arch}",
            f"model_name={meta.get('general.name', os.path.basename(gguf_path))}",
        ]
        with open(os.path.join(out_dir, "axioma_config.txt"), "w", encoding="utf-8") as cf:
            cf.write("\n".join(cfg_lines) + "\n")

        # 2. Vocabulario binario (vocab.bin)
        with open(os.path.join(out_dir, "vocab.bin"), "wb") as vf:
            vf.write(struct.pack("<I", vocab))
            for i in range(vocab):
                tbytes = decode_vocab_token(tokens[i], tok_model) if i < len(tokens) else f"<{i}>".encode("utf-8")
                vf.write(struct.pack("<I", len(tbytes)))
                vf.write(tbytes)
        print("[conv] vocab.bin listo", flush=True)

        # 3. Embedding + Output + Output Norm
        emb_info = tensors["token_embd.weight"]
        emb_path = os.path.join(out_dir, "embedding.bin")
        with open(emb_path, "wb") as ef:
            write_tensor_as_q4_file(f, data_start, emb_info, ef)
        print("[conv] embedding.bin listo", flush=True)

        out_info = tensors.get("output.weight")
        out_path = os.path.join(out_dir, "output.bin")
        if out_info is None or out_info is emb_info:
            # Pesos compartidos: output.bin es copia identica del embedding (evita reconvertir)
            with open(emb_path, "rb") as src, open(out_path, "wb") as dst:
                while True:
                    chunk = src.read(1 << 20)
                    if not chunk:
                        break
                    dst.write(chunk)
        else:
            with open(out_path, "wb") as of:
                write_tensor_as_q4_file(f, data_start, out_info, of)
        print("[conv] output.bin listo", flush=True)

        onorm = read_tensor_as_f32(f, data_start, tensors["output_norm.weight"])
        with open(os.path.join(out_dir, "output_norm.bin"), "wb") as nf:
            nf.write(struct.pack(f"<{len(onorm)}f", *onorm))

        # 4. Capas blk.{l}.bin en el orden exacto NW de axioma_qnss_core.cpp
        for l in range(n_layers):
            p = f"blk.{l}."
            buf = bytearray()

            def append_f32_vec(name: str, expected_len: int, default_val: float = 0.0) -> None:
                if name in tensors:
                    vals = read_tensor_as_f32(f, data_start, tensors[name])
                else:
                    vals = [default_val] * expected_len
                buf.extend(struct.pack(f"<{expected_len}f", *vals[:expected_len]))

            append_f32_vec(p + "attn_norm.weight", d_model, 1.0)
            write_tensor_as_q4_bytes(f, data_start, tensors[p + "attn_q.weight"], buf)
            write_tensor_as_q4_bytes(f, data_start, tensors[p + "attn_k.weight"], buf)
            write_tensor_as_q4_bytes(f, data_start, tensors[p + "attn_v.weight"], buf)
            write_tensor_as_q4_bytes(f, data_start, tensors[p + "attn_output.weight"], buf)
            append_f32_vec(p + "ffn_norm.weight", d_model, 1.0)
            write_tensor_as_q4_bytes(f, data_start, tensors[p + "ffn_gate.weight"], buf)
            write_tensor_as_q4_bytes(f, data_start, tensors[p + "ffn_up.weight"], buf)
            write_tensor_as_q4_bytes(f, data_start, tensors[p + "ffn_down.weight"], buf)
            append_f32_vec(p + "attn_q.bias", n_heads * head_dim, 0.0)
            append_f32_vec(p + "attn_k.bias", n_kv_heads * head_dim, 0.0)
            append_f32_vec(p + "attn_v.bias", n_kv_heads * head_dim, 0.0)

            with open(os.path.join(out_dir, f"blk.{l}.bin"), "wb") as lf:
                lf.write(buf)
            print(f"[conv] capa {l + 1}/{n_layers} lista ({time.time() - t_start:.0f}s)", flush=True)

        return {
            "ok": True,
            "gguf_version": version,
            "arch": arch,
            "n_layers": n_layers,
            "d_model": d_model,
            "n_heads": n_heads,
            "n_kv_heads": n_kv_heads,
            "head_dim": head_dim,
            "d_ff": d_ff,
            "vocab": vocab,
            "ctx": ctx,
            "bos": bos_id,
            "rope_neox": rope_neox,
            "out_dir": out_dir,
        }


def make_test_gguf(out_path: str) -> None:
    """Genera un archivo GGUF v3 real válido (con F32, F16, Q4_0, Q8_0 y vocabulario real) para pruebas."""
    rng = random.Random(20261119)
    n_layers, d, nh, nkv, hd, dff = 2, 64, 4, 2, 16, 128
    vocab_tokens = [
        "<unk>", "<s>", "</s>",
        "hola", " mundo", " axioma", " motor", " real", " funciona", " offline", "!", "\n", " ",
        "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z",
    ]
    while len(vocab_tokens) < 64:
        vocab_tokens.append(f"_t{len(vocab_tokens)}")
    vocab = len(vocab_tokens)

    def pack_str(s: str) -> bytes:
        b = s.encode("utf-8")
        return struct.pack("<Q", len(b)) + b

    kvs: List[Tuple[str, int, bytes]] = [
        ("general.architecture", GGUF_TYPE_STRING, pack_str("llama")),
        ("general.name", GGUF_TYPE_STRING, pack_str("AXIOMA-Test-GGUF-v3")),
        ("general.alignment", GGUF_TYPE_UINT32, struct.pack("<I", 32)),
        ("llama.block_count", GGUF_TYPE_UINT32, struct.pack("<I", n_layers)),
        ("llama.embedding_length", GGUF_TYPE_UINT32, struct.pack("<I", d)),
        ("llama.attention.head_count", GGUF_TYPE_UINT32, struct.pack("<I", nh)),
        ("llama.attention.head_count_kv", GGUF_TYPE_UINT32, struct.pack("<I", nkv)),
        ("llama.feed_forward_length", GGUF_TYPE_UINT32, struct.pack("<I", dff)),
        ("llama.context_length", GGUF_TYPE_UINT32, struct.pack("<I", 128)),
        ("llama.rope.freq_base", GGUF_TYPE_FLOAT32, struct.pack("<f", 10000.0)),
        ("llama.attention.layer_norm_rms_epsilon", GGUF_TYPE_FLOAT32, struct.pack("<f", 1e-5)),
        ("tokenizer.ggml.model", GGUF_TYPE_STRING, pack_str("llama")),
        ("tokenizer.ggml.bos_token_id", GGUF_TYPE_UINT32, struct.pack("<I", 1)),
        ("tokenizer.ggml.eos_token_id", GGUF_TYPE_UINT32, struct.pack("<I", 2)),
        ("tokenizer.ggml.tokens", GGUF_TYPE_ARRAY,
         struct.pack("<IQ", GGUF_TYPE_STRING, vocab) + b"".join(pack_str(t) for t in vocab_tokens)),
    ]

    tensor_blobs: List[Tuple[str, List[int], int, bytes]] = []

    def mk_q4_0(rows: int, cols: int, scale: float) -> bytes:
        out = bytearray()
        for _ in range(rows):
            for _b in range(cols // 32):
                vals = [rng.uniform(-scale, scale) for _ in range(32)]
                amax = max(abs(v) for v in vals)
                sc = amax / 7.0
                inv = 1.0 / sc if sc else 0.0
                out.extend(struct.pack("<e", sc))
                qs = bytearray(16)
                for j in range(16):
                    lo = max(0, min(15, int(round(vals[j] * inv)) + 8))
                    hi = max(0, min(15, int(round(vals[j + 16] * inv)) + 8))
                    qs[j] = lo | (hi << 4)
                out.extend(qs)
        return bytes(out)

    def mk_q8_0(rows: int, cols: int, scale: float) -> bytes:
        out = bytearray()
        for _ in range(rows):
            for _b in range(cols // 32):
                vals = [rng.uniform(-scale, scale) for _ in range(32)]
                amax = max(abs(v) for v in vals)
                sc = amax / 127.0
                inv = 1.0 / sc if sc else 0.0
                out.extend(struct.pack("<e", sc))
                out.extend(struct.pack("<32b", *[max(-127, min(127, int(round(v * inv)))) for v in vals]))
        return bytes(out)

    def mk_f32(n: int, base: float) -> bytes:
        return struct.pack(f"<{n}f", *[base + rng.uniform(-0.02, 0.02) for _ in range(n)])

    tensor_blobs.append(("token_embd.weight", [d, vocab], GGML_TYPE_Q4_0, mk_q4_0(vocab, d, 0.35)))
    tensor_blobs.append(("output.weight", [d, vocab], GGML_TYPE_Q8_0, mk_q8_0(vocab, d, 0.35)))
    tensor_blobs.append(("output_norm.weight", [d], GGML_TYPE_F32, mk_f32(d, 1.0)))
    for l in range(n_layers):
        p = f"blk.{l}."
        tensor_blobs.append((p + "attn_norm.weight", [d], GGML_TYPE_F32, mk_f32(d, 1.0)))
        tensor_blobs.append((p + "attn_q.weight", [d, nh * hd], GGML_TYPE_Q4_0, mk_q4_0(nh * hd, d, 0.12)))
        tensor_blobs.append((p + "attn_k.weight", [d, nkv * hd], GGML_TYPE_Q4_0, mk_q4_0(nkv * hd, d, 0.12)))
        tensor_blobs.append((p + "attn_v.weight", [d, nkv * hd], GGML_TYPE_Q8_0, mk_q8_0(nkv * hd, d, 0.12)))
        tensor_blobs.append((p + "attn_output.weight", [nh * hd, d], GGML_TYPE_Q4_0, mk_q4_0(d, nh * hd, 0.10)))
        tensor_blobs.append((p + "ffn_norm.weight", [d], GGML_TYPE_F32, mk_f32(d, 1.0)))
        tensor_blobs.append((p + "ffn_gate.weight", [d, dff], GGML_TYPE_Q4_0, mk_q4_0(dff, d, 0.09)))
        tensor_blobs.append((p + "ffn_up.weight", [d, dff], GGML_TYPE_Q8_0, mk_q8_0(dff, d, 0.09)))
        tensor_blobs.append((p + "ffn_down.weight", [dff, d], GGML_TYPE_Q4_0, mk_q4_0(d, dff, 0.06)))

    header = bytearray()
    header.extend(b"GGUF")
    header.extend(struct.pack("<IQQ", 3, len(tensor_blobs), len(kvs)))
    for k, vt, vbytes in kvs:
        header.extend(pack_str(k))
        header.extend(struct.pack("<I", vt))
        header.extend(vbytes)

    # Offsets relativos al inicio del bloque de datos alineados a 32 bytes
    data_buf = bytearray()
    for name, dims, ttype, blob in tensor_blobs:
        while len(data_buf) % 32 != 0:
            data_buf.append(0)
        offset = len(data_buf)
        data_buf.extend(blob)
        header.extend(pack_str(name))
        header.extend(struct.pack("<I", len(dims)))
        for dv in dims:
            header.extend(struct.pack("<Q", dv))
        header.extend(struct.pack("<IQ", ttype, offset))

    while len(header) % 32 != 0:
        header.append(0)

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(header)
        f.write(data_buf)
    print(f"GGUF v3 de prueba generado en {out_path} ({len(header) + len(data_buf)} bytes, {len(tensor_blobs)} tensores)")


def main() -> int:
    ap = argparse.ArgumentParser(description="Conversor GGUF -> AXIOMA-QNSS Core v1.0")
    ap.add_argument("--gguf", help="Ruta al archivo .gguf de entrada")
    ap.add_argument("--out", help="Directorio de salida AXIOMA-QNSS")
    ap.add_argument("--ctx", type=int, default=0, help="Contexto máximo opcional (default: min(2048, GGUF))")
    ap.add_argument("--inspect", help="Muestra metadata y tipos de tensor de un GGUF y sale")
    ap.add_argument("--make-test-gguf", help="Genera un archivo GGUF v3 válido sintético para pruebas")
    args = ap.parse_args()

    if args.inspect:
        inspect_gguf(args.inspect)
        return 0

    gguf_src = args.gguf
    if args.make_test_gguf:
        make_test_gguf(args.make_test_gguf)
        if not gguf_src:
            if not args.out:
                return 0
            gguf_src = args.make_test_gguf
    if not gguf_src or not args.out:
        ap.print_help()
        return 1

    res = convert_gguf_to_axioma(gguf_src, args.out, args.ctx)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
