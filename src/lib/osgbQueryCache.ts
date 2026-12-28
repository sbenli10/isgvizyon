import { registerCacheClearer } from "@/lib/queryClient";

type CacheEnvelope<T> = {
  savedAt: number;
  data: T;
};

const memoryCache = new Map<string, CacheEnvelope<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

export const OSGB_QUERY_CACHE_TTL_MS = 60_000;

export function readOsgbQueryCache<T>(key: string, ttlMs = OSGB_QUERY_CACHE_TTL_MS): T | null {
  const cached = memoryCache.get(key);
  if (!cached) return null;
  if (Date.now() - cached.savedAt > ttlMs) {
    memoryCache.delete(key);
    return null;
  }
  return cached.data as T;
}

export function writeOsgbQueryCache<T>(key: string, data: T) {
  memoryCache.set(key, { savedAt: Date.now(), data });
}

export function invalidateOsgbQueryCache(prefix?: string) {
  if (!prefix) {
    memoryCache.clear();
    inflight.clear();
    return;
  }

  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(prefix)) memoryCache.delete(key);
  }
  for (const key of Array.from(inflight.keys())) {
    if (key.startsWith(prefix)) inflight.delete(key);
  }
}

registerCacheClearer(() => invalidateOsgbQueryCache());

export async function cachedOsgbQuery<T>(
  key: string,
  loader: () => Promise<T>,
  options?: { ttlMs?: number; force?: boolean },
): Promise<T> {
  if (!options?.force) {
    const cached = readOsgbQueryCache<T>(key, options?.ttlMs);
    if (cached !== null) return cached;

    const pending = inflight.get(key) as Promise<T> | undefined;
    if (pending) return pending;
  }

  const request = loader()
    .then((data) => {
      writeOsgbQueryCache(key, data);
      return data;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, request);
  return request;
}
