const memoryFallbackStorage = new Map<string, string>();

function getNativeLocalStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    const storage = window.localStorage;
    if (!storage) return null;
    return storage;
  } catch {
    return null;
  }
}

export const safeStorage = {
  getItem(key: string): string | null {
    try {
      const storage = getNativeLocalStorage();
      if (storage) {
        return storage.getItem(key);
      }
    } catch {
      // Third-party iframe or private mode storage restriction
    }
    return memoryFallbackStorage.has(key) ? memoryFallbackStorage.get(key)! : null;
  },

  setItem(key: string, value: string): void {
    memoryFallbackStorage.set(key, value);
    try {
      const storage = getNativeLocalStorage();
      if (storage) {
        storage.setItem(key, value);
      }
    } catch {
      // Fallback already persisted in memoryFallbackStorage
    }
  },

  removeItem(key: string): void {
    memoryFallbackStorage.delete(key);
    try {
      const storage = getNativeLocalStorage();
      if (storage) {
        storage.removeItem(key);
      }
    } catch {
      // Ignore storage restriction
    }
  },

  clear(): void {
    memoryFallbackStorage.clear();
    try {
      const storage = getNativeLocalStorage();
      if (storage) {
        storage.clear();
      }
    } catch {
      // Ignore storage restriction
    }
  },
};

export function getSafeIndexedDB(): IDBFactory | null {
  try {
    if (typeof window === "undefined") return null;
    return window.indexedDB || null;
  } catch {
    return null;
  }
}
