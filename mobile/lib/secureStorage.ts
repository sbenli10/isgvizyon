import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { createWebStorage, type WebStorageLike } from "./webStorage";

const CHUNK_SIZE = 1800;
const META_SUFFIX = ".chunks";

function resolveBrowserStorage(): WebStorageLike | null {
  if (Platform.OS !== "web" || typeof globalThis === "undefined") return null;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

const webStorage = createWebStorage(resolveBrowserStorage());

async function getNativeItem(key: string) {
  const countRaw = await SecureStore.getItemAsync(`${key}${META_SUFFIX}`);
  if (!countRaw) return SecureStore.getItemAsync(key);
  const count = Number(countRaw);
  if (!Number.isInteger(count) || count < 1) return null;
  const parts = await Promise.all(
    Array.from({ length: count }, (_, index) => SecureStore.getItemAsync(`${key}.${index}`)),
  );
  return parts.every((part) => part !== null) ? parts.join("") : null;
}

async function removeNativeItem(key: string) {
  const countRaw = await SecureStore.getItemAsync(`${key}${META_SUFFIX}`);
  const count = Number(countRaw ?? 0);
  await Promise.all([
    SecureStore.deleteItemAsync(key),
    SecureStore.deleteItemAsync(`${key}${META_SUFFIX}`),
    ...Array.from({ length: Number.isInteger(count) ? count : 0 }, (_, index) =>
      SecureStore.deleteItemAsync(`${key}.${index}`),
    ),
  ]);
}

export const secureStorage = {
  async getItem(key: string) {
    return Platform.OS === "web" ? webStorage.getItem(key) : getNativeItem(key);
  },
  async setItem(key: string, value: string) {
    if (Platform.OS === "web") {
      await webStorage.setItem(key, value);
      return;
    }
    await removeNativeItem(key);
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value);
      return;
    }
    const parts = value.match(new RegExp(`.{1,${CHUNK_SIZE}}`, "gs")) ?? [];
    await Promise.all(parts.map((part, index) => SecureStore.setItemAsync(`${key}.${index}`, part)));
    await SecureStore.setItemAsync(`${key}${META_SUFFIX}`, String(parts.length));
  },
  async removeItem(key: string) {
    if (Platform.OS === "web") return webStorage.removeItem(key);
    return removeNativeItem(key);
  },
};

const ACTIVE_ORG_KEY = "isgvizyon.active-organization";
export const activeOrganizationStorage = {
  get: () => secureStorage.getItem(ACTIVE_ORG_KEY),
  set: (id: string) => secureStorage.setItem(ACTIVE_ORG_KEY, id),
  clear: () => secureStorage.removeItem(ACTIVE_ORG_KEY),
};
