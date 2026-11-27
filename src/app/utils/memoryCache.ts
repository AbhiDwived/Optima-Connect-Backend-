interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Lightweight, high-throughput in-memory TTL cache designed for storefront
 * read-heavy endpoints (categories, brands, banners, facets).
 * Reduces MongoDB aggregation workload and drops response times to sub-millisecond.
 */
class MemoryCache {
  private cache = new Map<string, CacheEntry<unknown>>();
  private maxEntries = 2000;

  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }

    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlSeconds: number): void {
    if (this.cache.size >= this.maxEntries) {
      // Purge expired keys or oldest 20% if at capacity
      this.evict();
    }

    this.cache.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  delete(key: string): void {
    this.cache.delete(key);
  }

  deleteByPrefix(prefix: string): void {
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  invalidatePrefix(prefix: string): void {
    this.deleteByPrefix(prefix);
  }

  clear(): void {
    this.cache.clear();
  }

  private evict(): void {
    const now = Date.now();
    let purged = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
        purged++;
      }
    }

    // If still at capacity after purging expired, delete first 200 oldest keys
    if (purged === 0 && this.cache.size >= this.maxEntries) {
      let count = 0;
      for (const key of this.cache.keys()) {
        this.cache.delete(key);
        count++;
        if (count >= 200) break;
      }
    }
  }
}

export const memoryCache = new MemoryCache();
