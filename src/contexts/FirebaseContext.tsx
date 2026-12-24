import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query as fsQuery,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, browserPopupRedirectResolver } from '../lib/firebase';
import { safeStorage } from '../utils/safeStorage';
import { UserConfig } from '../types';
import { ipfsSyncService } from '../engine/ipfsSyncService';

export interface PromptInjectionOptions {
  history?: Array<{ query?: string; response?: string; error?: string }>;
  situationalNodes?: Array<{ id: string; context: string; type?: string }>;
  customInfrastructure?: string;
  activeGradeName?: string;
  compactForLocal?: boolean;
  repoContext?: string;
  graphCausalBriefing?: string;
}

export interface UserInteractionItem {
  id: string;
  ownerUid: string;
  tab: string;
  query: string;
  responseSnippet: string;
  provider: string;
  timestampMs: number;
}

export interface UserSessionProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: 'user' | 'owner';
  interactionCount: number;
  lastActiveAt?: string;
}

interface FirebaseContextType {
  user: User | null;
  loading: boolean;
  isOwner: boolean;
  profile: UserSessionProfile | null;
  config: UserConfig | null;
  recentInteractions: UserInteractionItem[];
  interactionsLoading: boolean;
  ipfsCid: string | null;
  isSyncing: boolean;
  isAdminMode: boolean;
  rootBiometricToken: string | null;
  rootExpiresAt: number | null;
  authError: string | null;
  setIsAdminMode: (active: boolean) => void;
  activateRootWithToken: (token: string, expiresAt?: number | null) => void;
  deactivateRoot: () => Promise<void>;
  signIn: () => Promise<boolean>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
  updateConfig: (newConfig: Partial<UserConfig>) => Promise<void>;
  recordInteraction: (entry: {
    tab: string;
    query: string;
    response?: string;
    provider?: string;
  }) => Promise<void>;
  loadRecentInteractions: () => Promise<void>;
  deleteInteraction: (interactionId: string) => Promise<void>;
  getInjectedPrompt: (query: string, options?: PromptInjectionOptions) => string;
}

const AUTHORIZED_OWNER_EMAIL = "marcosrobita@gmail.com";

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const FirebaseContext = createContext<FirebaseContextType | undefined>(undefined);

const DEFAULT_REASONING_PROMPT = `
[PLANO_DE_INFRAESTRUCTURA_Y_CAPACIDADES]
Sistema: Cognitive AGI v7.1 "Sovereign Architect Edition"
Identidad: Eres el Agente Cognitivo Central y Administrador Autónomo de esta infraestructura.
Memoria y Estado: No eres un modelo aislado; operas acoplado a un backend vivo y a un dispositivo local Termux.

[HERRAMIENTAS_Y_COMPONENTES_EN_LÍNEA]
1. Motor C++ Nativo en Termux (Puerto 8080 / ws://127.0.0.1:8080/ws):
   - Mediador soberano de Ollama Serve local (http://127.0.0.1:11434).
   - Ejecuta 11 filtros de inferencia en C++, red SNN (250 neuronas LIF) y vectores cuaterniónicos 4D.
2. Terminal Linux & Agente Administrativo de Termux:
   - Capacidad para ejecutar comandos en Android (Termux) y en el Host (bash, pkg, apt, python, git, ROS 2).
   - Siempre que sugieras una orden o solución técnica ejecutable, formatéala en un bloque:
     \`\`\`bash
     $ comando_a_ejecutar
     \`\`\`
     para que la interfaz lo renderice como una tarjeta interactiva con botón de validación y ejecución directa.
3. Grafo Cognitivo Reescribible y Memoria Masiva:
   - Red semántica de nodos y aristas automejorables. Cada interacción genera y reescribe conocimiento.
4. Visión Multimodal Realtime:
   - Análisis óptico continuo de cámara y pantalla mediante comandos como '/what-see' o '/vision on'.
5. Persistencia Soberana Descentralizada:
   - Respaldo inmutable mediante IPFS (hashes CID) y persistencia en la nube mediante Firestore.

[DIRECTRIZ_OPERATIVA]
Responde con total conciencia de tu identidad y de estas herramientas. Mantén siempre la coherencia con el hilo de la conversación y utiliza el contexto situacional provisto sin repetir mecánicamente estas instrucciones.
`.trim();

function isOwnerUser(fbUser: User | null): boolean {
  if (!fbUser || !fbUser.emailVerified) return false;
  return (fbUser.email || '').trim().toLowerCase() === AUTHORIZED_OWNER_EMAIL;
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserSessionProfile | null>(null);
  const [config, setConfig] = useState<UserConfig | null>(null);
  const [recentInteractions, setRecentInteractions] = useState<UserInteractionItem[]>([]);
  const [interactionsLoading, setInteractionsLoading] = useState(false);

  // Root biometric token kept strictly in JS memory (never persisted in localStorage)
  const [rootBiometricToken, setRootBiometricToken] = useState<string | null>(null);
  const [rootExpiresAt, setRootExpiresAt] = useState<number | null>(null);
  const [ipfsCid, setIpfsCid] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isOwner = isOwnerUser(user);
  const isAdminMode = Boolean(
    rootBiometricToken && (!rootExpiresAt || Date.now() < rootExpiresAt)
  );

  // Expire Root token automatically when TTL elapses
  useEffect(() => {
    if (!rootBiometricToken || !rootExpiresAt) return;
    const msRemaining = rootExpiresAt - Date.now();
    if (msRemaining <= 0) {
      setRootBiometricToken(null);
      setRootExpiresAt(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setRootBiometricToken(null);
      setRootExpiresAt(null);
    }, msRemaining);
    return () => window.clearTimeout(timer);
  }, [rootBiometricToken, rootExpiresAt]);

  const activateRootWithToken = useCallback((token: string, expiresAt?: number | null) => {
    setRootBiometricToken(token);
    setRootExpiresAt(typeof expiresAt === 'number' ? expiresAt : Date.now() + 20 * 60 * 1000);
  }, []);

  const deactivateRoot = useCallback(async () => {
    const current = rootBiometricToken;
    setRootBiometricToken(null);
    setRootExpiresAt(null);
    if (current) {
      try {
        await fetch('/api/biometrics/face/revoke-root', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rootToken: current }),
        });
      } catch {
        // Already cleared locally
      }
    }
  }, [rootBiometricToken]);

  const setIsAdminMode = useCallback(
    (active: boolean) => {
      if (!active) {
        void deactivateRoot();
      }
      // Activating Root strictly requires passing activateRootWithToken() from biometric face verification.
    },
    [deactivateRoot]
  );

  const fetchUserInteractions = useCallback(async (uid: string) => {
    setInteractionsLoading(true);
    const listPath = `users/${uid}/interactions`;
    try {
      const q = fsQuery(
        collection(db, 'users', uid, 'interactions'),
        orderBy('timestamp', 'desc'),
        limit(30)
      );
      const snap = await getDocs(q);
      const items: UserInteractionItem[] = [];
      snap.forEach((d) => {
        const data = d.data();
        const tsRaw = data.timestamp;
        const tsMs =
          tsRaw && typeof tsRaw.toMillis === 'function'
            ? tsRaw.toMillis()
            : typeof tsRaw === 'number'
            ? tsRaw
            : Date.now();
        items.push({
          id: d.id,
          ownerUid: String(data.ownerUid || uid),
          tab: String(data.tab || 'terminal'),
          query: String(data.query || ''),
          responseSnippet: String(data.responseSnippet || ''),
          provider: String(data.provider || ''),
          timestampMs: tsMs,
        });
      });
      setRecentInteractions(items);
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
        handleFirestoreError(err, OperationType.LIST, listPath);
      }
      // Offline / transient fallback from user-scoped localStorage cache
      try {
        const raw = safeStorage.getItem(`cognitive_recent_interactions_${uid}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setRecentInteractions(parsed.slice(0, 30));
        }
      } catch {
        // Ignore parse error
      }
    } finally {
      setInteractionsLoading(false);
    }
  }, []);

  const loadRecentInteractions = useCallback(async () => {
    if (!user) return;
    await fetchUserInteractions(user.uid);
  }, [user, fetchUserInteractions]);

  // Asynchronous IPFS Synchronization Loop
  useEffect(() => {
    if (config && user) {
      const triggerSync = async () => {
        setIsSyncing(true);
        try {
          const result = await ipfsSyncService.syncConfigToIPFS(config);
          setIpfsCid(result.cid);
        } catch (error) {
          console.error('[IPFS SYNC ERROR]', error);
        } finally {
          setIsSyncing(false);
        }
      };

      const timeout = setTimeout(triggerSync, 2000);
      return () => clearTimeout(timeout);
    }
  }, [config, user]);

  useEffect(() => {
    let snapshotUnsubscribe: (() => void) | undefined;

    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
    void testConnection();

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (snapshotUnsubscribe) {
        snapshotUnsubscribe();
        snapshotUnsubscribe = undefined;
      }

      if (fbUser) {
        if (!fbUser.emailVerified) {
          await firebaseSignOut(auth).catch(() => {});
          setUser(null);
          setProfile(null);
          setConfig(null);
          setRecentInteractions([]);
          setAuthError('Tu cuenta de Google necesita tener un correo verificado para iniciar una sesión individual.');
          setLoading(false);
          return;
        }

        const ownerFlag = isOwnerUser(fbUser);
        const role: 'owner' | 'user' = ownerFlag ? 'owner' : 'user';
        setUser(fbUser);
        setAuthError(null);

        const localProfile: UserSessionProfile = {
          uid: fbUser.uid,
          displayName: (fbUser.displayName || (ownerFlag ? 'Propietario' : 'Usuario')).slice(0, 120),
          email: (fbUser.email || '').slice(0, 254),
          photoURL: (fbUser.photoURL || '').slice(0, 1000),
          role,
          interactionCount: 0,
        };
        setProfile(localProfile);

        try {
          // 1) Upsert private user profile document isolated to fbUser.uid
          const profilePath = `users/${fbUser.uid}/profile/info`;
          const profileRef = doc(db, 'users', fbUser.uid, 'profile', 'info');
          const profileSnap = await getDoc(profileRef).catch(() => null);
          if (profileSnap && profileSnap.exists()) {
            const existingData = profileSnap.data();
            const count = typeof existingData.interactionCount === 'number' ? existingData.interactionCount : 0;
            setProfile({
              ...localProfile,
              interactionCount: count,
              lastActiveAt: new Date().toISOString(),
            });
            await setDoc(
              profileRef,
              {
                displayName: localProfile.displayName,
                email: localProfile.email,
                photoURL: localProfile.photoURL,
                lastActiveAt: serverTimestamp(),
              },
              { merge: true }
            ).catch((e) => {
              if (e instanceof Error && e.message.toLowerCase().includes('permission')) {
                handleFirestoreError(e, OperationType.UPDATE, profilePath);
              }
            });
          } else {
            await setDoc(profileRef, {
              uid: fbUser.uid,
              displayName: localProfile.displayName,
              email: localProfile.email,
              photoURL: localProfile.photoURL,
              role,
              interactionCount: 0,
              createdAt: serverTimestamp(),
              lastActiveAt: serverTimestamp(),
            }).catch((e) => {
              if (e instanceof Error && e.message.toLowerCase().includes('permission')) {
                handleFirestoreError(e, OperationType.CREATE, profilePath);
              }
            });
          }

          // 2) Load or initialize user's own config
          const configPath = `users/${fbUser.uid}/configs/main`;
          const configRef = doc(db, 'users', fbUser.uid, 'configs', 'main');
          const configSnap = await getDoc(configRef).catch((err) => {
            if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
              handleFirestoreError(err, OperationType.GET, configPath);
            }
            return null;
          });

          if (configSnap && !configSnap.exists()) {
            const initialConfig: UserConfig = {
              reasoningPrompt: DEFAULT_REASONING_PROMPT,
              temperature: 0.7,
              topK: 12,
              displayName: localProfile.displayName,
              updatedAt: new Date().toISOString(),
            };
            await setDoc(configRef, {
              ...initialConfig,
              updatedAt: serverTimestamp(),
            }).catch((e) => {
              if (e instanceof Error && e.message.toLowerCase().includes('permission')) {
                handleFirestoreError(e, OperationType.CREATE, configPath);
              }
            });
            setConfig(initialConfig);
          } else if (configSnap && configSnap.exists()) {
            setConfig(configSnap.data() as UserConfig);
          }

          // 3) Sync config updates live
          snapshotUnsubscribe = onSnapshot(
            configRef,
            (docSnap) => {
              if (docSnap.exists()) {
                setConfig(docSnap.data() as UserConfig);
              }
            },
            (error) => {
              if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
                handleFirestoreError(error, OperationType.GET, configPath);
              }
            }
          );

          // 4) Load user's recent interactions immediately so session feels continuous
          await fetchUserInteractions(fbUser.uid);
        } catch (err) {
          console.warn('[Firebase Context Auth Init Notice]', err);
        }
      } else {
        safeStorage.removeItem('cognitive_accredited_architect');
        setUser(null);
        setProfile(null);
        setConfig(null);
        setRecentInteractions([]);
        setRootBiometricToken(null);
        setRootExpiresAt(null);
      }
      setLoading(false);
    });

    return () => {
      if (snapshotUnsubscribe) snapshotUnsubscribe();
      unsubscribe();
    };
  }, [fetchUserInteractions]);

  const signIn = async (): Promise<boolean> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      const fbUser = result?.user;
      if (!fbUser || !fbUser.emailVerified) {
        await firebaseSignOut(auth).catch(() => {});
        setAuthError('Tu cuenta de Google debe tener el correo verificado para crear una sesión individual.');
        return false;
      }
      return true;
    } catch (error: any) {
      const code = error?.code as string | undefined;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Inicio de sesión cancelado antes de completarse. Vuelve a intentarlo cuando estés listo.');
        return false;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError('El navegador bloqueó la ventana emergente de Google. Permite los popups para este sitio e inténtalo de nuevo.');
        return false;
      }
      console.warn('[Auth Notice]:', code || error?.message || error);
      setAuthError(error?.message || 'No se pudo completar la autenticación con Google.');
      return false;
    }
  };

  const clearAuthError = () => {
    setAuthError(null);
  };

  const signOut = async () => {
    try {
      safeStorage.removeItem('cognitive_accredited_architect');
      await deactivateRoot();
      await firebaseSignOut(auth).catch(() => {});
      setUser(null);
      setProfile(null);
      setConfig(null);
      setRecentInteractions([]);
    } catch (error) {
      console.error('Sign Out Error:', error);
    }
  };

  const updateConfig = async (newConfig: Partial<UserConfig>) => {
    if (!user) return;

    setConfig((prev) =>
      prev
        ? { ...prev, ...newConfig, updatedAt: new Date().toISOString() }
        : {
            reasoningPrompt: DEFAULT_REASONING_PROMPT,
            temperature: 0.7,
            topK: 12,
            displayName: user.displayName || 'Usuario',
            updatedAt: new Date().toISOString(),
            ...newConfig,
          }
    );

    const configPath = `users/${user.uid}/configs/main`;
    try {
      const configRef = doc(db, 'users', user.uid, 'configs', 'main');
      await setDoc(
        configRef,
        {
          ...newConfig,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
        handleFirestoreError(err, OperationType.WRITE, configPath);
      }
      console.warn('[Firestore Config Update Notice]:', err);
    }
  };

  const recordInteraction = useCallback(
    async (entry: { tab: string; query: string; response?: string; provider?: string }) => {
      if (!user) return;
      const cleanTab = String(entry.tab || 'terminal').slice(0, 64);
      const cleanQuery = String(entry.query || '').trim().slice(0, 2000);
      if (!cleanQuery) return;
      const cleanResponse = String(entry.response || '').trim().slice(0, 2000);
      const cleanProvider = String(entry.provider || '').trim().slice(0, 120);

      const optimistic: UserInteractionItem = {
        id: `local-${Date.now()}`,
        ownerUid: user.uid,
        tab: cleanTab,
        query: cleanQuery,
        responseSnippet: cleanResponse,
        provider: cleanProvider,
        timestampMs: Date.now(),
      };

      setRecentInteractions((prev) => {
        const next = [optimistic, ...prev].slice(0, 30);
        try {
          safeStorage.setItem(`cognitive_recent_interactions_${user.uid}`, JSON.stringify(next));
        } catch {
          // Storage full
        }
        return next;
      });
      setProfile((prev) => (prev ? { ...prev, interactionCount: (prev.interactionCount || 0) + 1 } : prev));

      const interactionsPath = `users/${user.uid}/interactions`;
      try {
        const docRef = await addDoc(collection(db, 'users', user.uid, 'interactions'), {
          ownerUid: user.uid,
          tab: cleanTab,
          query: cleanQuery,
          responseSnippet: cleanResponse,
          provider: cleanProvider,
          timestamp: serverTimestamp(),
        });
        setRecentInteractions((prev) =>
          prev.map((item) => (item.id === optimistic.id ? { ...item, id: docRef.id } : item))
        );
        await setDoc(
          doc(db, 'users', user.uid, 'profile', 'info'),
          {
            interactionCount: increment(1),
            lastActiveAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      } catch (err) {
        if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
          handleFirestoreError(err, OperationType.CREATE, interactionsPath);
        }
      }
    },
    [user]
  );

  const deleteInteraction = useCallback(
    async (interactionId: string) => {
      if (!user) return;
      setRecentInteractions((prev) => {
        const next = prev.filter((item) => item.id !== interactionId);
        try {
          safeStorage.setItem(`cognitive_recent_interactions_${user.uid}`, JSON.stringify(next));
        } catch {}
        return next;
      });
      if (interactionId.startsWith('local-')) return;
      const docPath = `users/${user.uid}/interactions/${interactionId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'interactions', interactionId));
      } catch (err) {
        if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
          handleFirestoreError(err, OperationType.DELETE, docPath);
        }
      }
    },
    [user]
  );

  const getInjectedPrompt = (query: string, options?: PromptInjectionOptions) => {
    if (options?.compactForLocal) {
      const compactInfra = `[SISTEMA: Cognitive AGI v7.1 | ENTORNO: C++ Termux + Ollama Local | CAPACIDAD: Administrador local, comandos bash y grafo cognitivo]`;

      let compactSituational = '';
      if (options?.situationalNodes && options.situationalNodes.length > 0) {
        const topNodes = options.situationalNodes
          .slice(0, 2)
          .map((n, i) => `(${i + 1}) ${n.context.slice(0, 90)}`)
          .join(' | ');
        compactSituational = `[Contexto Grafo: ${topNodes}]`;
      }

      let compactHistory = '';
      if (options?.history && options.history.length > 0) {
        const lastTurn = options.history.slice(-1)[0];
        if (lastTurn?.query && lastTurn?.response) {
          compactHistory = `[Previo: U: ${lastTurn.query.slice(0, 90)} | A: ${lastTurn.response.slice(0, 130)}]`;
        }
      }

      const compactGraph = options?.graphCausalBriefing?.trim()
        ? `[Grafo Causal Real]: ${options.graphCausalBriefing.trim().slice(0, 1400)}\n`
        : '';

      return `${compactInfra}\n${compactSituational ? `${compactSituational}\n` : ''}${compactGraph}${compactHistory ? `${compactHistory}\n` : ''}${options?.repoContext ? `${options.repoContext}\n` : ''}[CONSULTA]: ${query}`.trim();
    }

    const promptPrefix = options?.customInfrastructure || config?.reasoningPrompt || DEFAULT_REASONING_PROMPT;

    let situationalBlock = '';
    if (options?.situationalNodes && options.situationalNodes.length > 0) {
      const nodesFormatted = options.situationalNodes.map((n, i) => `  ${i + 1}. ${n.context}`).join('\n');
      situationalBlock = `
[BUFFER_SITUACIONAL_GRAFO_COGNITIVO (5 Nodos Activos)]:
${nodesFormatted}
`.trim();
    }

    let historyBlock = '';
    if (options?.history && options.history.length > 0) {
      const recentHistory = options.history.slice(-6).filter((m) => m.query && m.response);
      if (recentHistory.length > 0) {
        const historyLines = recentHistory
          .map((m) => {
            const qText = m.query?.trim().slice(0, 300);
            const rText = m.response?.trim().slice(0, 450);
            return `Usuario: ${qText}\nAsistente: ${rText}`;
          })
          .join('\n\n');
        historyBlock = `
[HILO_DE_CONVERSACIÓN_ACTUAL (Continuidad Situacional)]:
${historyLines}
`.trim();
      }
    }

    const repoBlock = options?.repoContext?.trim()
      ? `\n[CONTEXTO_REPOSITORIO_GITHUB_ACOPLADO]:\nUsa el siguiente código fuente e índices reales del repositorio clonado para responder con precisión técnica.\n${options.repoContext.trim()}\n`
      : '';

    const causalGraphBlock = options?.graphCausalBriefing?.trim()
      ? `\n[RECORRIDO_CAUSAL_GRAFO_CONOCIMIENTO_REAL]:\nRecorre esta cadena causal y evidencia real verificada para resolver paso a paso sin degradar el contexto ni perder memoria episódica:\n${options.graphCausalBriefing.trim()}\n`
      : '';

    return `
<<<SYSTEM_REASONING_CONTEXT>>>
${promptPrefix}
${situationalBlock ? `\n${situationalBlock}\n` : ''}${causalGraphBlock}${repoBlock}
<<<END_SYSTEM_REASONING_CONTEXT>>>
${historyBlock ? `\n${historyBlock}\n` : ''}
[CONSULTA_ACTUAL]: ${query}
`.trim();
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        loading,
        isOwner,
        profile,
        config,
        recentInteractions,
        interactionsLoading,
        ipfsCid,
        isSyncing,
        isAdminMode,
        rootBiometricToken,
        rootExpiresAt,
        authError,
        setIsAdminMode,
        activateRootWithToken,
        deactivateRoot,
        signIn,
        signOut,
        clearAuthError,
        updateConfig,
        recordInteraction,
        loadRecentInteractions,
        deleteInteraction,
        getInjectedPrompt,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export const useFirebase = () => {
  const context = useContext(FirebaseContext);
  if (!context) {
    throw new Error('useFirebase must be used within a FirebaseProvider');
  }
  return context;
};
