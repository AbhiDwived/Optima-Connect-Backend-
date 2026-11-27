import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE, csrfCookieDomain } from '../utils/authCookies';
import config from '../config';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const equal = (left: unknown, right: unknown): boolean => {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export default function cookieCsrf(req: Request, res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();

  // Telemetry event ingestion (sendBeacon cannot send custom x-csrf-token headers)
  if (req.path.includes('/marketing/events/track') || req.path.includes('/marketing/event-log/track')) {
    return next();
  }

  const authHeader = req.headers.authorization;
  const hasBearerToken = Boolean(authHeader && /^Bearer\s+/i.test(authHeader) && !authHeader.includes('cookie-session'));
  if (hasBearerToken) return next();

  const usesCookieAuth = Boolean(
    req.cookies?.[ACCESS_COOKIE] ||
    req.cookies?.[REFRESH_COOKIE] ||
    req.cookies?.ig_access ||
    req.cookies?.ig_refresh
  );
  if (!usesCookieAuth) return next();

  const allowedOrigins = new Set([
    new URL(config.domain_url).origin,
    'https://optimaconnect.in',
    'https://www.optimaconnect.in',
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:3100',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:3001',
    'http://127.0.0.1:3100',
  ]);
  const source = req.get('origin') || req.get('referer');
  let sourceOrigin = '';
  try { sourceOrigin = source ? new URL(source).origin : ''; } catch { sourceOrigin = ''; }
  if (sourceOrigin && !allowedOrigins.has(sourceOrigin)) {
    return res.status(403).json({ success: false, message: 'Untrusted request origin' });
  }

  const expectedCsrf = req.cookies?.[CSRF_COOKIE] || req.cookies?.ig_csrf;
  const receivedCsrf = req.get('x-csrf-token');

  if (expectedCsrf) {
    if (!receivedCsrf || !equal(expectedCsrf, receivedCsrf)) {
      return res.status(403).json({ success: false, message: 'Invalid CSRF token' });
    }
  } else {

    if (!sourceOrigin || !allowedOrigins.has(sourceOrigin)) {
      return res.status(403).json({ success: false, message: 'Invalid CSRF token' });
    }

    const newCsrf = crypto.randomBytes(32).toString('base64url');
    res.cookie(CSRF_COOKIE, newCsrf, {
      secure: config.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      ...(csrfCookieDomain ? { domain: csrfCookieDomain } : {}),
      httpOnly: false,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    res.setHeader('X-CSRF-Token', newCsrf);
  }

  next();
}
