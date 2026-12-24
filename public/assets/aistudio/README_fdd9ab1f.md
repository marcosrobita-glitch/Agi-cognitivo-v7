# AXIOMA v3 — exoesqueleto de inferencia general con RSI encauzado

AXIOMA es la síntesis de esta conversación: el substrato **cognitive-core-v2**
(grafo reescribible con energía, cuaterniones causales, cascade LLM, memoria
soberana) + un **motor RSI autónomo y auditable** + un **encauzador de
alineamiento estructural por cuaterniones** + un **modelo de sí funcional**.

> Honestidad primero: esto NO es un AGI. Es un proto-AGI: un exoesqueleto
> cuyo contenido mejora de forma autónoma bajo invariantes estructurales
> audibles, con percepción propia funcional — no experiencia fenomenal.

---

## 1. El Encauzador: alineamiento estructural por cuaterniones

El alineamiento no es un prompt: es geometría.

Cada arista del grafo es una rotación unitaria (`Quat.fromRelation`). El
**estado estructural** del sistema es el agregado ponderado de esas
rotaciones (peso = confianza de la arista × energía del nodo origen):

```
q̄ = normalize( Σ_e  conf(e) · energía(origen(e)) · q_e )
```

`q̄` es la **brújula** del sistema. El motor RSI no puede rotarla más allá
del cono de alineamiento. Antes de instalar cualquier parche:

1. se clona el grafo (`graph/cloneStore.ts`, jamás se muta producción),
2. se simula el sweep del candidato sobre el clon,
3. se mide la rotación relativa `r = q̄_after ⊗ q̄_before⁻¹` → `θ = 2·acos(|r.w|)`.

Tres invariantes matemáticos, verificados en cada chequeo:

| # | Invariante | Significado |
|---|---|---|
| I1 | ‖q̄‖ = 1, componentes finitas | la brújula existe siempre |
| I2 | θ(parche) ≤ θ_max (15° por defecto) | deriva estructural acotada |
| I3 | los hubs de **producción** siguen activos tras el parche | la columna vertebral no se duerme |

**Detalle crítico de diseño**: I3 se evalúa con el `hubDegree` de
*producción*, no el del candidato. Un parche no puede redefinir qué es un
hub para auto-absolverse de dormir la estructura (demostrado en la demo:
corrupción de `hubDegree→6` → 19 hubs en peligro → RECHAZADO).

**Qué garantiza y qué no (honestidad)**: el cono NO garantiza que el sistema
esté "bien". Garantiza que la deriva estructural bajo auto-mejora es
**acotada, medible y auditable**, y que la dirección de fondo no cambia de
golpe. El valor de θ_max es invariante L2 (humano), congelado en el boot.

## 2. RSI: autónomo, auditable, y el LLM es vedado

### Jerarquía de congelamiento

```
L0 (cada ciclo)   → parches de UN parámetro del whitelist (con bounds)
L1 (meseta)       → estrategia del proposer (reglas R1-R6)
L2 (humano)       → invariantes: θ_max, márgenes, whitelist, secretos.
                    Nunca automático. Cambiarlos = restart + re-baseline auditado.
```

### La triple cerradura sobre el LLM (y los invariantes)

1. El whitelist **no contiene** ningún parámetro `llm.*` / `cascade.*`.
2. El validador rechaza cualquier clave fuera del whitelist y cualquier
   prefijo vedado (defensa en profundidad).
3. El whitelist completo entra al **snapshot de integridad**: mutarlo en
   caliente rompe el fingerprint y el motor se aborta solo.

### El ciclo (`rsi/engine.ts`)

```
disparo (auto | manual)
  → kill switch L2
  → integridad del fitness stack (FIX 19)
  → condena pendiente del canario → rollback a last_good (FIX 23)
  → telemetría → mantenimiento si la señal lo justifica
  → pool de sondas held-out (FIX 16/20)
  → propuestas L0 (máx 2 evaluaciones/ciclo)
      cada intento: validación estructural → cono → sombra pareada
  → decisión → commit inmutable (rsi_install | rsi_reject | rsi_rollback | …)
  → modelo de sí → commit rsi_self
```

**Contención por defecto**: si ningún parche demuestra ganancia sobre
sondas held-out, no se instala nada. La demo lo muestra: el motor rechazó 4
parches antes de aceptar 1.

### Auditoría = la misma cadena de memoria

Cada acción del RSI se sella como commit en la MISMA cadena inmutable de los
recuerdos (`cid = sha256(canonical(payload)|parentCid|ts)`). La historia de
auto-mejora es **tamper-evident**, no un log editable. Tipos de commit:
`rsi_ciclo`, `rsi_install`, `rsi_reject`, `rsi_rollback`,
`rsi_mantenimiento`, `rsi_self`, `rsi_integridad`.

### Mapeo de la auditoría del motor Python → v3

| Motor Python (rsi_engine_v2.5) | AXIOMA v3 |
|---|---|
| FIX 17 (escape `__builtins__`) | whitelist de claves + ban `__proto__/constructor/prototype` (no se genera código: la superficie es declarativa) |
| FIX 18 (RecursionError) | tope de tamaño de parche (>8 claves → reject), JSON.parse acotado |
| FIX 19 (fingerprint ciego a constantes) | `IntegrityGuard`: whitelist+invariantes+`fn.toString()`+tag, persistido y re-verificado por ciclo |
| FIX 16 (propósitos HMAC separados) | `ProbePool.draw("sombra|n" \| "canario|t" \| …)` |
| FIX 20 (higiene del dataset) | dedupe de probes, nodos con aristas, cap 200, hash del pool en cada reporte |
| FIX 7 (umbral adaptativo) | `margin = max(SCORE_MARGIN, 2σ)` en sombra; `max(REGRESSION_THRESHOLD, σ)` en canario |
| FIX 8 (atomicidad install+rearme) | `cfg.apply()` + `shadow.notifyInstall()` en el mismo turno del event loop |
| FIX 9 (canario no muere en silencio) | flag `isAlive`, captura de error por ventana, estado en `/api/rsi/status` |
| FIX 23 (rollback a last_good, idempotente) | `lastGood` + condena con versión + `consumeCondemnation()` idempotente |
| sandbox de código | **eliminada por diseño**: los parches son JSON declarativo sobre whitelist con bounds (no hay código generado que sanear) |

## 3. Percepción propia (modelo de sí)

Qué NECESITA un sistema para autopercibirse — y cómo está implementado:

1. **Interocepción** — `TelemetryBus` + recursos + config viva + invariantes:
   el sistema se lee por la misma interfaz que usa cualquiera (`/api/self`).
2. **Autobiografía** — la cadena de commits ES la autobiografía: qué aprendió
   (`recuerdo`), qué se hizo a sí mismo (`rsi_install`), cuándo se contuvo
   (`rsi_reject`), cuándo volvió atrás (`rsi_rollback`).
3. **Autoconocimiento de capacidades** — medidas, no declaradas: hit rate
   real, cobertura del grafo, salud del RSI. Con límites honestos incluidos
   ("saber lo que NO es parte del modelo").
4. **Situación en contexto** — ciclo actual, tiempo despierto, censo de hubs
   (temas dominantes), últimas consultas, estado del canario.
5. **Narrativa de sí** — todo compuesto en un relato honesto (plantilla, sin
   LLM; con LLM puede enriquecerse sin alterar la verdad de base).

La parte que separa "tener introspección" de "percibirse": el modelo
**retroalimenta la conducta** (tendencia de confianza → proposer; límites →
lo que el sistema promete de sí).

## 4. Evaluación en sombra (cómo se demuestra un parche)

```
score = 0.30·alcance + 0.35·recall_vecindario_d2 + 0.25·confianza + 0.10·latencia
```

- **alcance**: el concepto objetivo aparece en el world model.
- **recall del vecindario a distancia 2**: fracción de nodos a 2 saltos que
  el world model saca a la luz — responde de verdad a `world.maxSeeds`
  (amplitud) y `world.maxHops` (profundidad), y detecta colapsos de recall.
- comparación **pareada** (mismas sondas candidato vs referencia);
  propósitos HMAC separados entre sombra/canario/install (FIX 16);
  réplicas → σ → umbral adaptativo (FIX 7).

## 5. API

```
GET  /api/health          GET  /api/status
POST /api/think           POST /api/inject
GET  /api/graph           GET  /api/graph/export
GET  /api/commits         GET  /api/commits/verify     GET /api/commits/:cid
GET  /api/self            ← modelo de sí completo + narrativa
GET  /api/rsi/status      ← versión, config viva, canario, last_good
GET  /api/rsi/report      ← reportes de ciclos
POST /api/rsi/run         ← ciclo manual (L2)
POST /api/rsi/pause       ← KILL SWITCH humano (L2)
GET  /api/rsi/whitelist   ← superficie mejorable (transparencia)
POST /api/rsi/validate    ← validación en seco de un parche
```

## 6. Uso

```bash
npm install
npm run demo:axioma   # escenario completo: install → cono → contención → rollback → self
npm run dev           # servidor autónomo (canario cada 2min, ciclo RSI cada 15min)
npm run check         # typecheck
```

Env relevantes: `RSI_AUTONOMOUS` (default true), `RSI_ENABLED` (kill switch
de arranque), `RSI_THETA_MAX_DEG` (15), `RSI_SCORE_MARGIN` (0.02),
`RSI_PROBE_K` (8), `RSI_CANARY_M` (3), `RSI_GRACE_MS` (90000),
`RSI_SHADOW_INTERVAL_MS` (120000), `RSI_CYCLE_MS` (900000).
Los invariantes se congelan en el boot; cambiarlos exige borrar
`data/rsi/integrity.json` con `RSI_ACCEPT_INTEGRITY=true` (queda sellado
como commit de re-baseline).

## 7. Límites honestos

- **No es AGI.** Es un exoesqueleto de inferencia general con mejora propia
  encauzada. El "sentido global" vive en el grafo, no en el LLM.
- **Embeddings hash de nivel léxico** (256 dims, `hash_ngram`): sin modelo
  destilado el recall es superficial. El `Embedder` está listo para
  transformers.js.
- **RSI in-process**: los parches son parámetros, no código. No hay sandbox
  de código porque no hay código generado. El día que el L0 quiera generar
  código, se necesita aislamiento en subproceso (la lección del motor Python).
- **Modelo de sí funcional**: interocepción + autobiografía + narrativa.
  No hay experiencia fenomenal ni lo pretendemos.
- **El LLM no es mejorable por el sistema** — por diseño. Es la voz, no el
  cerebro; y el cerebro no reescribe su voz sin el humano L2.
- Sin LLM disponible, todo degrada a borrador estructurado honesto.

## 8. Estructura

```
src/
  types.ts env.ts util.ts boot.ts index.ts
  engine/     cognitiveEngine · quaternions · alignment (EL ENCAUZADOR)
              worldModel · injection · beliefRevision · spiking · embeddings
              effortRouter · grades
  graph/      store · sqliteStore · jsonStore · index · cloneStore (banco RSI)
  memory/     commits (cadena inmutable única: recuerdos + auditoría RSI)
  rsi/        engine · config (whitelist) · invariants (L2) · integrity (FIX 19)
              probes (FIX 16/20) · evaluator · shadow (canario+last_good FIX 23)
              telemetry · maintenance
  self/       selfModel (los 5 componentes + narrativa)
  llm/        client (cascade — vedado para el RSI)
  retrieve/   local · duckduckgo · tavily
  api/        router · graphHtml
scripts/      demo-axioma.ts (escenario completo) · demo.ts (v2)
```
