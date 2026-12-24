#!/usr/bin/env python3
"""
rsi_engine_v2.6_root_hitl.py — Motor RSI con Staging, HITL y Modo Root de Producción.

Changelog v2.6:
  [NEW ROOT MODE] Soporte para escritura en caliente sobre archivos reales del sistema 
                  con respaldo automático (snapshots) y doble llave de seguridad (HITL + Root Flag).
"""
import argparse
import ast
import csv
import json
import hashlib
import hmac
import importlib.util
import inspect
import logging
import math
import random
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from collections import deque
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Optional, Tuple

log = logging.getLogger("rsi")

Pair = Tuple[float, float]  # (input, expected)


# ---------------------------------------------------------------------------
# 1. TAREA OBJETIVO
# ---------------------------------------------------------------------------
def oracle(x: float) -> float:
    return x * 1.25 + 3.0


INPUT_DOMAIN = (-100.0, 100.0)
TOLERANCE = 1e-3
TRAIN_N = 40
HELDOUT_N = 30
HELDOUT_SECRET = b"agi-v7-held-out-secret-v2"


# ---------------------------------------------------------------------------
# 2. METRICAS Y SCORE
# ---------------------------------------------------------------------------
@dataclass
class Metrics:
    p50_ms: float = 0.0
    p95_ms: float = 0.0
    accuracy: float = 0.0
    errors: int = 0
    n: int = 0

    def score(self) -> float:
        if self.n == 0:
            return -1e9
        return self.accuracy * 1000.0 - self.p95_ms * 10.0 - self.errors * 50.0

    def summary(self) -> str:
        return (f"acc={self.accuracy:.2%} p95={self.p95_ms:.1f}ms "
                f"errs={self.errors} score={self.score():.1f}")


def measure(core_fn, pairs) -> Metrics:
    lat, correct, errors = [], 0, 0
    for x, y_exp in pairs:
        t0 = time.perf_counter()
        try:
            y = core_fn(x)
            dt = (time.perf_counter() - t0) * 1000.0
            lat.append(dt)
            if (isinstance(y, (int, float)) and not isinstance(y, bool)
                    and math.isfinite(y) and abs(y - y_exp) < TOLERANCE):
                correct += 1
        except Exception:
            errors += 1
            lat.append((time.perf_counter() - t0) * 1000.0)
    lat.sort()
    n = len(pairs)
    return Metrics(
        p50_ms=lat[n // 2] if lat else 0.0,
        p95_ms=lat[min(n - 1, int(n * 0.95))] if lat else 0.0,
        accuracy=correct / n if n else 0.0,
        errors=errors, n=n,
    )


# ---------------------------------------------------------------------------
# 3. FINGERPRINT DEL FITNESS STACK
# ---------------------------------------------------------------------------
FITNESS_FREEZE_TAG = b"agi-v7.0-fitness-freeze-v3"


def fitness_fingerprint() -> str:
    material = "\n\n".join([
        inspect.getsource(oracle),
        inspect.getsource(Metrics.score),
        inspect.getsource(measure),
        inspect.getsource(_Validator),
        inspect.getsource(validate_code),
        inspect.getsource(Objective),
        inspect.getsource(FunctionObjective),
        inspect.getsource(DatasetObjective),
        inspect.getsource(ShadowMonitor),
        repr((TOLERANCE, INPUT_DOMAIN, TRAIN_N, HELDOUT_N,
              FITNESS_FREEZE_TAG, HELDOUT_SECRET)),
    ])
    return hashlib.sha256(FITNESS_FREEZE_TAG + material.encode("utf-8")).hexdigest()


def sha256(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


# ---------------------------------------------------------------------------
# 4. OBJECTIVES
# ---------------------------------------------------------------------------
class Objective:
    def train(self) -> list:
        raise NotImplementedError

    def draw_heldout(self, key: str) -> list:
        raise NotImplementedError

    def state_hash(self) -> str:
        raise NotImplementedError


class FunctionObjective(Objective):
    def __init__(self, train_seed: int = 42, secret: bytes = HELDOUT_SECRET):
        self._secret = secret
        rng = random.Random(train_seed)
        self._train = tuple((x, oracle(x))
                            for x in (rng.uniform(*INPUT_DOMAIN)
                                      for _ in range(TRAIN_N)))
        self._train_hash = sha256(repr(self._train))

    def train(self) -> list:
        return self._train

    def draw_heldout(self, key: str) -> list:
        d = hmac.new(self._secret, key.encode(), hashlib.sha256).digest()
        rng = random.Random(int.from_bytes(d, "big"))
        return [(x, oracle(x))
                for x in (rng.uniform(*INPUT_DOMAIN) for _ in range(HELDOUT_N))]

    def state_hash(self) -> str:
        return sha256(repr((self._secret, INPUT_DOMAIN,
                            TRAIN_N, HELDOUT_N, self._train_hash)))


def _load_pairs(path: Path) -> list:
    pairs = []
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            pairs.append((float(row["x"]), float(row["y"])))
    return pairs


class DatasetObjective(Objective):
    def __init__(self, path: Path, pool_frac: float = 0.5,
                 secret: bytes = HELDOUT_SECRET):
        self._secret = secret
        self._file_hash = hashlib.sha256(Path(path).read_bytes()).hexdigest()
        pairs = _load_pairs(path)
        if len(pairs) < 4 * HELDOUT_N:
            raise ValueError(f"dataset demasiado pequeno: {len(pairs)} filas")
        d = hmac.new(self._secret, b"dataset-split", hashlib.sha256).digest()
        rng = random.Random(int.from_bytes(d, "big"))
        idx = list(range(len(pairs)))
        rng.shuffle(idx)
        n_pool = max(HELDOUT_N, int(len(pairs) * pool_frac))
        self._pool = tuple(pairs[i] for i in idx[:n_pool])
        self._train = tuple(pairs[i] for i in idx[n_pool:])
        self._pool_hash = sha256(repr(self._pool))
        self._train_hash = sha256(repr(self._train))

    def train(self) -> list:
        return self._train

    def draw_heldout(self, key: str) -> list:
        d = hmac.new(self._secret, key.encode(), hashlib.sha256).digest()
        rng = random.Random(int.from_bytes(d, "big"))
        k = min(len(self._pool), HELDOUT_N)
        return rng.sample(self._pool, k)

    def state_hash(self) -> str:
        return sha256(repr((
            self._file_hash, self._secret,
            len(self._train), len(self._pool),
            self._train_hash, self._pool_hash,
        )))


# ---------------------------------------------------------------------------
# 5. STAGING Y ROOT DEPLOYMENT MANAGER (MODO ROOT)
# ---------------------------------------------------------------------------
class StagingManager:
    def __init__(self, queue_path: Path = Path("staging_proposals.json")):
        self.queue_path = queue_path

    def load_queue(self) -> list:
        if not self.queue_path.exists():
            return []
        try:
            return json.loads(self.queue_path.read_text(encoding="utf-8"))
        except Exception:
            return []

    def save_queue(self, queue: list):
        self.queue_path.write_text(json.dumps(queue, indent=2), encoding="utf-8")

    def add_proposal(self, patch_source: str, metrics: Metrics, version: str):
        queue = self.load_queue()
        proposal_id = hashlib.sha256(patch_source.encode()).hexdigest()[:8]
        
        if any(p["id"] == proposal_id for p in queue):
            return

        proposal = {
            "id": proposal_id,
            "version": version,
            "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
            "score": metrics.score(),
            "accuracy": metrics.accuracy,
            "p95_ms": metrics.p95_ms,
            "source": patch_source
        }
        queue.append(proposal)
        self.save_queue(queue)
        log.info(f"  [HITL] Propuesta {proposal_id} almacenada en staging ({self.queue_path})")


class RootDeployer:
    """Gestiona la ejecucion en caliente sobre la infraestructura real con backups automaticos."""
    def __init__(self, target_file: Path = Path("live_target_module.py"), backup_dir: Path = Path("backups")):
        self.target_file = target_file
        self.backup_dir = backup_dir
        self.backup_dir.mkdir(parents=True, exist_ok=True)

    def create_backup(self) -> Optional[Path]:
        if not self.target_file.exists():
            log.warning(f"El archivo objetivo {self.target_file} no existe aun. Se creara uno nuevo.")
            return None
        ts = time.strftime("%Y%m%d_%H%M%S")
        backup_path = self.backup_dir / f"{self.target_file.name}.{ts}.bak"
        shutil.copy2(self.target_file, backup_path)
        log.info(f"  [ROOT] Backup de seguridad creado en: {backup_path}")
        return backup_path

    def deploy_hot(self, source_code: str) -> bool:
        log.info(f"  [ROOT] Iniciando despliegue en caliente sobre {self.target_file}...")
        
        # 1. Crear backup previo
        backup_path = self.create_backup()

        # 2. Validar sintaxis del parche antes de escribir
        ok, msg = validate_code(source_code)
        if not ok:
            log.error(f"  [ROOT] Abortando despliegue. Fallo de validacion AST: {msg}")
            return False

        # 3. Escritura atomica (escribir a temporal y renombrar)
        temp_file = self.target_file.with_suffix(".tmp")
        try:
            temp_file.write_text(source_code, encoding="utf-8")
            temp_file.replace(self.target_file)
            log.info(f"  [ROOT SUCCESS] Código reescrito con exito en caliente en {self.target_file}")
            return True
        except Exception as e:
            log.error(f"  [ROOT ERROR] Fallo critico durante la escritura en caliente: {e}")
            if backup_path and backup_path.exists():
                shutil.copy2(backup_path, self.target_file)
                log.warning("  [ROLLBACK AUTOMATICO] Restaurado desde el backup de seguridad.")
            return False


class TargetSystem:
    def __init__(self, core_fn):
        self.lock = threading.Lock()
        self.core_fn = core_fn
        self.version = "1.0.0"
        self.history = []
        self.metrics: Optional[Metrics] = None
        self.source: str = ""

    def execute_core_logic(self, data):
        return self.core_fn(data)

    def current_fn(self):
        with self.lock:
            return self.core_fn

    def install(self, core_fn, version: str, metrics: Metrics, source: str = ""):
        with self.lock:
            self.history.append({
                "version": self.version,
                "core_fn": self.core_fn,
                "metrics": self.metrics,
                "source":  self.source,
            })
            self.core_fn = core_fn
            self.version = version
            self.metrics = metrics
            self.source = source


# ---------------------------------------------------------------------------
# 6. VALIDADOR AST
# ---------------------------------------------------------------------------
ALLOWED_IMPORTS = {"time", "math"}
BANNED_NAMES = {
    "__import__", "eval", "exec", "compile", "open", "input",
    "globals", "locals", "vars", "getattr", "setattr", "delattr",
    "breakpoint", "exit", "quit", "memoryview",
}


class _Validator(ast.NodeVisitor):
    def __init__(self):
        self.errors = []

    def visit_Import(self, node):
        for a in node.names:
            if a.name.split(".")[0] not in ALLOWED_IMPORTS:
                self.errors.append(f"import no permitido: {a.name}")
        self.generic_visit(node)

    def visit_ImportFrom(self, node):
        if (node.module or "").split(".")[0] not in ALLOWED_IMPORTS:
            self.errors.append(f"from-import no permitido: {node.module}")
        self.generic_visit(node)

    def visit_Name(self, node):
        if node.id in BANNED_NAMES:
            self.errors.append(f"nombre prohibido: {node.id}")
        self.generic_visit(node)

    def visit_Attribute(self, node):
        if node.attr.startswith("__") and node.attr.endswith("__"):
            self.errors.append(f"dunder prohibido: {node.attr}")
        self.generic_visit(node)


def validate_code(source: str) -> Tuple[bool, str]:
    try:
        tree = ast.parse(source)
    except SyntaxError as e:
        return False, f"syntax: {e}"

    v = _Validator()
    v.visit(tree)
    if v.errors:
        return False, "; ".join(v.errors)

    ok = False
    for node in tree.body:
        if isinstance(node, ast.ClassDef) and node.name == "OptimizedCore":
            for sub in node.body:
                if isinstance(sub, ast.FunctionDef) and sub.name == "execute_core_logic":
                    ok = True
    if not ok:
        return False, "falta OptimizedCore.execute_core_logic"
    return True, "ok"


# ---------------------------------------------------------------------------
# 7. SANDBOX
# ---------------------------------------------------------------------------
class Sandbox:
    def __init__(self, workdir: Path):
        self.workdir = workdir
        self.workdir.mkdir(parents=True, exist_ok=True)
        self.calls = 0

    def load_from_source(self, source: str) -> Tuple[bool, str, Optional[object]]:
        ok, msg, _, core_fn = self.load(source)
        return ok, msg, core_fn

    def load(self, source: str) -> Tuple[bool, str, str, Optional[object]]:
        self.calls += 1
        ok, msg = validate_code(source)
        if not ok:
            return False, msg, "", None

        h = sha256(source)[:12]
        path = self.workdir / f"patch_{h}.py"
        path.write_text(source, encoding="utf-8")

        ok, msg = self._fuzz(path)
        if not ok:
            return False, msg, h, None

        spec = importlib.util.spec_from_file_location(f"patch_{h}", path)
        mod = importlib.util.module_from_spec(spec)
        try:
            spec.loader.exec_module(mod)
            inst = mod.OptimizedCore()
        except Exception as e:
            return False, f"load: {e}", h, None
        return True, f"ok[{h}]", h, inst.execute_core_logic

    @staticmethod
    def _fuzz(path: Path) -> Tuple[bool, str]:
        script = f'''
import importlib.util, math, random, sys
spec = importlib.util.spec_from_file_location("cand", r"{path}")
mod = importlib.util.module_from_spec(spec)
try:
    spec.loader.exec_module(mod); core = mod.OptimizedCore()
except Exception as e:
    print("LOAD_FAIL:", e); sys.exit(2)
rng = random.Random(0)
for _ in range(50):
    x = rng.uniform(-100, 100)
    try:
        y = core.execute_core_logic(x)
    except Exception as e:
        print("RAISED_ON_VALID:", x, repr(e)); sys.exit(5)
    if not isinstance(y, (int, float)) or isinstance(y, bool):
        print("BAD_TYPE:", x); sys.exit(3)
    if not math.isfinite(y):
        print("NON_FINITE:", x); sys.exit(4)
print("OK")
'''
        try:
            r = subprocess.run([sys.executable, "-c", script],
                               capture_output=True, text=True, timeout=15)
            return ("OK" in r.stdout), (r.stdout.strip() or r.stderr.strip())
        except subprocess.TimeoutExpired:
            return False, "fuzz timeout"


# ---------------------------------------------------------------------------
# 8. POOL DE PARCHES Y GENERADORES
# ---------------------------------------------------------------------------
SLOW_PATCH = '''
import time
class OptimizedCore:
    def execute_core_logic(self, data):
        time.sleep(0.03)
        return data * 1.25 + 3.0
'''

GOOD_PATCH = '''
import math
class OptimizedCore:
    def execute_core_logic(self, data):
        if isinstance(data, bool) or not isinstance(data, (int, float)):
            raise TypeError("numerico requerido")
        if not math.isfinite(data):
            raise ValueError("no finito")
        return data * 1.25 + 3.0
'''

PATCHES = {"slow": SLOW_PATCH, "good": GOOD_PATCH}
SEQS = {"default": ["slow", "good", "good"]}


class LocalGenerator:
    def __init__(self, hint="default"):
        self.hint = hint
        self.i = 0

    def propose(self, metrics, current_source=""):
        seq = SEQS.get(self.hint, SEQS["default"])
        name = seq[self.i % len(seq)]
        self.i += 1
        return PATCHES[name]


# ---------------------------------------------------------------------------
# 9. SHADOW MONITOR Y CONFIGURACION DEL MOTOR
# ---------------------------------------------------------------------------
@dataclass
class EngineConfig:
    max_iterations: int = 6
    min_improvement: float = 1.0
    sandbox_budget: int = 50
    generalization_slack: float = 0.05
    shadow_enabled: bool = False


class RSIEngineV2:
    def __init__(self, target, sandbox, generator, obj, cfg=EngineConfig()):
        self.target = target
        self.sandbox = sandbox
        self.generator = generator
        self.obj = obj
        self.cfg = cfg
        self.staging = StagingManager()
        self.best_train = -1e18
        self.best_metrics = None
        self.current_source = ""

    def run(self):
        log.info("=== Motor RSI v2.6 (Modo Root + HITL): Inicio de ciclo continuo ===")
        base = measure(self.target.current_fn(), self.obj.train())
        self.best_train = base.score()
        self.best_metrics = base
        log.info(f"baseline: {base.summary()}")

        for cycle in range(1, self.cfg.max_iterations + 1):
            log.info(f"--- Ciclo de Busqueda {cycle} ---")
            patch = self.generator.propose(self.best_metrics, self.current_source)
            ok, msg, core_fn = self.sandbox.load_from_source(patch)
            if not ok:
                log.warning(f"  RECHAZADO (sandbox): {msg}")
                continue

            m_train = measure(core_fn, self.obj.train())
            if m_train.score() <= self.best_train + self.cfg.min_improvement:
                log.info(f"  RECHAZADO (train): {m_train.summary()}")
                continue

            m_hold = measure(core_fn, self.obj.draw_heldout(f"cycle-{cycle}"))
            if m_hold.accuracy < m_train.accuracy - self.cfg.generalization_slack:
                log.warning(f"  RECHAZADO (held-out): no generaliza")
                continue

            # Enviar a Staging
            version = f"1.{cycle}.0"
            self.staging.add_proposal(patch, m_hold, version)
            log.info(f"  VALIDADO Y STAGED: {m_hold.summary()} -> En espera de aprobacion humana.")
        
        log.info("=== Fin de ciclo de exploracion. Propuestas listas en staging. ===")


# ---------------------------------------------------------------------------
# 10. CLI Y GESTION DE COMANDOS (HITL + ROOT MODE)
# ---------------------------------------------------------------------------
BASELINE_CORE = '''
import time
class OptimizedCore:
    def execute_core_logic(self, data):
        time.sleep(0.05)
        return data * 1.0
'''


def list_proposals():
    staging = StagingManager()
    queue = staging.load_queue()
    if not queue:
        print("No hay propuestas pendientes en la bandeja de staging.")
        return
    print(f"\n=== Propuestas Pendientes en Staging ({len(queue)}) ===")
    for p in queue:
        print(f"ID: {p['id']} | Versión: {p['version']} | Fecha: {p['timestamp']}")
        print(f"Score: {p['score']:.1f} | Acc: {p['accuracy']:.2%} | p95: {p['p95_ms']:.1f}ms")
        print("-" * 50)


def apply_proposal(proposal_id: str, enable_root: bool, target_file: Path):
    staging = StagingManager()
    queue = staging.load_queue()
    target_prop = None
    remaining = []
    
    for p in queue:
        if p["id"].startswith(proposal_id):
            target_prop = p
        else:
            remaining.append(p)
            
    if not target_prop:
        print(f"Error: No se encontró ninguna propuesta con ID que comience con '{proposal_id}'.")
        return

    # Verificación de doble llave de seguridad
    if not enable_root:
        print("\n[BLOQUEO DE SEGURIDAD] La propuesta fue seleccionada pero el **Modo Root** esta desactivado.")
        print("Para aplicar modificaciones directas en caliente sobre la infraestructura, debes incluir el flag:")
        print(f"  python rsi_engine_v2.py --apply-proposal {proposal_id} --enable-root-mode\n")
        return

    print(f"\n[ALERTA] Modo Root ACTIVO. Aplicando propuesta {target_prop['id']} sobre {target_file}...")
    
    root_deployer = RootDeployer(target_file=target_file)
    success = root_deployer.deploy_hot(target_prop["source"])
    
    if success:
        staging.save_queue(remaining)
        print(f"[EXITO] Propuesta {target_prop['id']} aplicada correctamente en caliente. Staging actualizado.")
    else:
        print("[ERROR CRITICO] El despliegue en caliente fallo. El sistema se mantuvo seguro mediante rollback.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--iterations", type=int, default=6)
    ap.add_argument("--list-proposals", action="store_true", help="lista propuestas pendientes de aprobacion")
    ap.add_argument("--apply-proposal", type=str, default=None, help="aplica una propuesta por su ID")
    ap.add_argument("--enable-root-mode", action="store_true", help="INTERRUPTOR ROOT: Habilita la escritura en caliente en produccion")
    ap.add_argument("--target-file", type=str, default="live_target_module.py", help="Archivo de infraestructura destino")
    args = ap.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(message)s", datefmt="%H:%M:%S")

    if args.list_proposals:
        list_proposals()
        return

    if args.apply_proposal:
        apply_proposal(args.apply_proposal, args.enable_root_mode, Path(args.target_file))
        return

    # Modo de ejecucion del motor autonomo en segundo plano
    obj = FunctionObjective()
    
    # Crear un archivo objetivo inicial si no existe
    target_path = Path(args.target_file)
    if not target_path.exists():
        target_path.write_text(BASELINE_CORE, encoding="utf-8")

    ns = {}
    exec(target_path.read_text(encoding="utf-8"), ns)
    target = TargetSystem(ns["OptimizedCore"]().execute_core_logic)
    
    sandbox = Sandbox(Path(tempfile.mkdtemp(prefix="rsi_patches_")))
    generator = LocalGenerator()
    
    engine = RSIEngineV2(target, sandbox, generator, obj, EngineConfig(max_iterations=args.iterations))
    engine.run()


if __name__ == "__main__":
    main()
