export type WebStorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export function createWebStorage(storage: WebStorageLike | null) {
  const memory = new Map<string, string>();
  return {
    async getItem(key: string) {
      try {
        const value = storage?.getItem(key);
        if (value !== null && value !== undefined) return value;
      } catch {
        // Privacy mode or browser policy can disable localStorage.
      }
      return memory.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      memory.set(key, value);
      try {
        storage?.setItem(key, value);
      } catch {
        // The in-memory copy keeps the current browser session operational.
      }
    },
    async removeItem(key: string) {
      memory.delete(key);
      try {
        storage?.removeItem(key);
      } catch {
        // Storage may be unavailable; memory is already cleared.
      }
    },
  };
}
