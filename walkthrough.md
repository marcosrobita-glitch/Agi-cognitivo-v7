# Security Summary

**Reviewed Files**: 14 (`server.ts`, `src/server/webLockdownMiddleware.ts`, `src/server/architectInfraRoute.ts`, `src/utils/safePublicFetch.ts`, `src/utils/ownerSessionBridge.ts`, `src/components/WebLockdownGate.tsx`, `src/components/ArchitectAccreditationModal.tsx`, `src/components/SystemAdminPanel.tsx`, `src/components/AuthPanel.tsx`, `src/contexts/FirebaseContext.tsx`, `src/App.tsx`, `src/components/Header.tsx`, `public/sw.js`, `firestore.rules`)
**Issues Resolved**: 5 (code & rules hardened; external Google AI Studio / Google Cloud sharing and dependency upgrades noted under Follow-Up)

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Open Web Links & Unprotected API Routes | `server.ts`, `src/App.tsx` | 182, 54 | Anyone opening the development or shared web links could view the full interface and invoke backend `/api/*` endpoints without signing in. | Critical | Fixed | Added fail-closed server middleware (`src/server/webLockdownMiddleware.ts`) requiring an in-memory owner access token for all `/api/*`, `/v1/*`, and setup script endpoints, plus a full-screen `WebLockdownGate` before mounting app views or data fetches. |
| Shell Command Execution in Admin & Sandbox Routes | `server.ts` | 3250, 3332 | `/api/system/terminal` trusted a client `isAdmin` flag and `/api/sandbox/execute` passed raw input to shell `exec`, enabling arbitrary command execution. | Critical | Fixed | Replaced shell `exec` with `execFile` (`shell: false`) limited strictly to an allowlist of safe diagnostic binaries without shell operators, and enforced server-verified owner session checks. |
| Weak File Path Check on Source Rewrite | `server.ts` | 3279 | `/api/system/rewrite` checked directory containment using a raw string prefix without `path.sep` boundary enforcement and had no server-side session gate. | High | Fixed | Added server-verified owner check, normalized `path.resolve` with trailing `path.sep` confinement, and blocked writes to sensitive config and auth files. |
| Hardcoded Client Admin Bypass & Open Google Sign-In | `src/contexts/FirebaseContext.tsx`, `src/components/ArchitectAccreditationModal.tsx` | 159, 32 | A hardcoded client credential key allowed any visitor to claim Root mode locally, and Google Sign-In accepted non-owner accounts. | High | Fixed | Removed the hardcoded client key and direct admin bypass, and enforced verified Google email matching strictly against the owner's email (`marcosrobita@gmail.com`). |
| Permissive Firestore Rules for Non-Owner Accounts | `firestore.rules` | 15 | Any authenticated Google account (including previously invited users) could read/write Firestore documents under their UID, and schema helpers lacked strict key allowlists. | High | Fixed | Restricted all Firestore access strictly to verified `marcosrobita@gmail.com`, added strict allowed-key and length checks, and verified immutable creation timestamps. |
| External Platform Audit Logs, Sharing & Package Updates | Google AI Studio / `bun.lock` | — | Workspace logs contain no external Google AI Studio duplication history; dependency audit flagged upstream transitive advisories (`proxy-addr`, `websocket-driver`, `sharp`, `protobufjs`, `vite`). | Medium | Needs Follow-Up | External platform sharing must be revoked in Google AI Studio ("Share -> Private") and checked in Google Cloud Audit Logs; transitive package upgrades can be applied separately if desired. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Owner Session & Password Hashing | `src/server/webLockdownMiddleware.ts` | Passwords are verified server-side with salted `scrypt` and constant-time comparison, rate-limited per IP, and issued as HMAC-signed in-memory session tokens revocable on lock or password rotation. |
| Architect Infra Chat Auth | `src/server/architectInfraRoute.ts` | Protects chat and history behind independent salted `scrypt` verification, HMAC Bearer tokens held only in React memory, and safe JSX rendering. |
| Public URL Scraping | `src/utils/safePublicFetch.ts` | Blocks non-HTTP schemes, embedded URL credentials, localhost/internal domains, and private/metadata IP ranges before and after redirects. |
| Offline Cache Invalidation | `public/sw.js` | Bumped Service Worker cache version to `cogni-agi-edge-v7.3` so older cached web shells on previously invited browsers are cleared. |

## PoC Verification

### Unauthenticated Access Through Web Links Blocked
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication on Web UI & Backend APIs |
| Impact | Critical |
| Affected File | `src/server/webLockdownMiddleware.ts:242`, `src/App.tsx:55` |
| Test Scenario | Unauthenticated `GET /api/status`, `POST /api/think`, `POST /api/system/terminal`, and visiting `/` in browser without unlocking. |

#### How It Was Fixed
Added `registerWebLockdownMiddleware` ahead of all backend API routes and gated `App.tsx` behind `WebLockdownGate`, returning HTTP `401` `{ locked: true }` on API requests and showing only the lock screen in the browser until the owner authenticates.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request arrives at `GET /api/status` or `POST /api/system/terminal` without `X-Owner-Access` / `Authorization` token | Middleware intercepts at `src/server/webLockdownMiddleware.ts:242` |
| 2 | `isProtectedPath(req.path)` returns `true` and `extractOwnerToken(req)` returns `null` | Immediate `401` JSON response `{ success: false, locked: true }` |
| 3 | Visitor opens `/` in browser | `App.tsx` sees `ownerToken === null` and renders `<WebLockdownGate />` without loading workspace views or API data |

#### Conclusion
**Fix Verified** - Neither the workspace interface nor backend endpoints can be accessed through the web links by unauthenticated visitors or previously invited users.

### Command Injection & Arbitrary File Rewrite Blocked
#### Summary
| Field | Value |
|---|---|
| Issue Type | Shell Command Injection & Weak Path Boundary Check |
| Impact | Critical |
| Affected File | `server.ts:3239`, `server.ts:3310` |
| Test Scenario | Sending `command: "ls && cat .env"` to `/api/system/terminal` and `filePath: ".env"` or `"../../etc/passwd"` to `/api/system/rewrite`. |

#### How It Was Fixed
Replaced shell `exec` with `execFile` (`shell: false`) gated by `SAFE_TERMINAL_BINARIES` and shell-operator rejection, and added strict `path.resolve` + `path.sep` confinement plus sensitive file denylists on `/api/system/rewrite`, all requiring a server-verified owner session.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request without valid owner token hits `/api/system/terminal` or `/api/system/rewrite` | Rejected at lockdown middleware (`401`) |
| 2 | Authenticated request sends `ls && cat .env` to `runSafeAllowlistedCommand` | Rejected by `/[;&|`$<>\\\r\n]/` guard at `server.ts:3248` with `403` |
| 3 | Authenticated request sends `../../etc/passwd` or `.env` to `/api/system/rewrite` | Blocked by `startsWith(baseDir + path.sep)` and `PROTECTED_REWRITE_FILES` at `server.ts:3315` with `403` |

#### Conclusion
**Fix Verified** - Shell metacharacters, unauthorized binaries, and path-traversal writes are blocked at runtime.
