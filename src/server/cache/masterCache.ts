const masterCache = new Map<string, { value: unknown; expiresAt: number }>();

export function getCachedMaster<T>(key: string, ttlMs = 30000): T | undefined {
  const entry = masterCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    masterCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function setCachedMaster<T>(key: string, value: T, ttlMs = 30000) {
  masterCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function invalidateMasterCache(prefix?: string) {
  if (!prefix) {
    masterCache.clear();
    return;
  }
  for (const key of masterCache.keys()) {
    if (key.startsWith(prefix)) masterCache.delete(key);
  }
}
