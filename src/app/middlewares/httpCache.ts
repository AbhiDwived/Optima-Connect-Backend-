import { Request, Response, NextFunction } from 'express';

interface CachedResponse {
  statusCode: number;
  body: string | Buffer;
  headers: Record<string, string>;
  expiresAt: number;
}

/**
 * High-performance In-Memory HTTP Cache for public storefront API endpoints.
 * Intercepts public GET requests and serves pre-rendered responses in < 1ms,
 * preventing repeated database aggregations and network serialization overhead.
 */
class HttpMemoryCache {
  private cache = new Map<string, CachedResponse>();
  private readonly maxEntries = 2000;

  get(key: string): CachedResponse | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry;
  }

  set(key: string, data: CachedResponse): void {
    if (this.cache.size >= this.maxEntries) {
      this.evict();
    }
    this.cache.set(key, data);
  }

  deleteByPrefix(prefix: string): void {
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  clear(): void {
    this.cache.clear();
  }

  private evict(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
      }
    }
    if (this.cache.size >= this.maxEntries) {
      const keysToDelete = Array.from(this.cache.keys()).slice(0, Math.floor(this.maxEntries * 0.25));
      for (const k of keysToDelete) {
        this.cache.delete(k);
      }
    }
  }
}

export const httpCacheStore = new HttpMemoryCache();

// Public storefront API route prefixes eligible for HTTP caching
const CACHEABLE_PREFIXES = [
  '/api/banner',
  '/api/category',
  '/api/brand',
  '/api/product',
  '/api/seller',
  '/api/blog',
  '/api/reviews',
  '/api/coupon/active',
  '/api/coupon/product',
  '/api/slug',
  '/api/subslug',
  '/api/subscription/plans',
  '/api/tax/regions',
  '/api/hsn',
  '/api/page-content',
  '/api/marketing/page-content',
  '/api/health',
];

// Sensitive, administrative, or authenticated route fragments that must NEVER be cached
const PRIVATE_PATTERNS = [
  '/admin',
  '/inventory-stats',
  '/filter-options',
  '/catalog-integrity',
  '/affiliate-products',
  '/inactive-draft',
  '/low-stock',
  '/my-',
  '/withdrawals',
  '/seller-settings',
  '/create',
  '/update',
  '/delete',
  '/bulk-',
  '/sync-',
  '/user',
  '/auth',
  '/cart',
  '/checkout',
  '/wishlist',
  '/payment',
  '/upload',
  '/reports',
];

export const httpCacheMiddleware = (req: Request, res: Response, next: NextFunction) => {
  // On mutation requests (POST, PUT, PATCH, DELETE), auto-purge matching cache prefixes
  if (req.method !== 'GET') {
    const path = req.path.toLowerCase();
    for (const prefix of CACHEABLE_PREFIXES) {
      if (path.startsWith(prefix)) {
        httpCacheStore.deleteByPrefix(`GET:${prefix}`);
      }
    }
    if (path.includes('page-content')) {
      httpCacheStore.deleteByPrefix('GET:/api/page-content');
      httpCacheStore.deleteByPrefix('GET:/api/marketing/page-content');
    }
    return next();
  }

  // Never cache requests that carry an Authorization header
  if (req.headers.authorization) {
    return next();
  }

  const path = req.path;

  // Verify route is within cacheable storefront catalog scope
  const isCacheable = CACHEABLE_PREFIXES.some(prefix => path.startsWith(prefix)) || path === '/' || path === '/api/health';
  if (!isCacheable) {
    return next();
  }

  // Guard against caching administrative or merchant dashboard sub-routes
  const isPrivate = PRIVATE_PATTERNS.some(pattern => path.includes(pattern));
  if (isPrivate) {
    return next();
  }

  const cacheKey = `GET:${req.originalUrl}`;
  const cached = httpCacheStore.get(cacheKey);

  if (cached) {
    res.setHeader('X-Cache-Status', 'HIT');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    res.setHeader('CDN-Cache-Control', 'max-age=300');
    res.setHeader('Cloudflare-CDN-Cache-Control', 'max-age=300');

    // Return 304 Not Modified if ETag matches client validator
    const ifNoneMatch = req.headers['if-none-match'];
    if (ifNoneMatch && cached.headers['etag'] && ifNoneMatch === cached.headers['etag']) {
      return res.status(304).end();
    }

    for (const [headerName, headerValue] of Object.entries(cached.headers)) {
      res.setHeader(headerName, headerValue);
    }
    return res.status(cached.statusCode).send(cached.body);
  }

  // Cache MISS: Attach Cloudflare and CDN edge caching directives and intercept response body
  res.setHeader('X-Cache-Status', 'MISS');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('CDN-Cache-Control', 'max-age=300');
  res.setHeader('Cloudflare-CDN-Cache-Control', 'max-age=300');

  const originalSend = res.send.bind(res);

  res.send = function (body: any): Response {
    if (res.statusCode >= 200 && res.statusCode < 300 && body) {
      try {
        const headersToStore: Record<string, string> = {};
        const contentType = res.getHeader('content-type');
        if (contentType) headersToStore['content-type'] = String(contentType);
        const etag = res.getHeader('etag');
        if (etag) headersToStore['etag'] = String(etag);

        // Extended TTL for heavy static catalogs and feeds (30 mins), standard TTL 5 mins
        const ttl = (path.includes('sitemap') || path.includes('feed')) ? 1800 : 300;

        httpCacheStore.set(cacheKey, {
          statusCode: res.statusCode,
          body,
          headers: headersToStore,
          expiresAt: Date.now() + ttl * 1000,
        });
      } catch {
        // Silently continue if serialization fails
      }
    }
    return originalSend(body);
  };

  next();
};
