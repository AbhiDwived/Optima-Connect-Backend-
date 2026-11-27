import crypto from 'crypto';
import { CookieOptions, Response } from 'express';
import config from '../config';

export const ACCESS_COOKIE = config.NODE_ENV === 'production' ? '__Host-ig_access' : 'ig_access';
export const REFRESH_COOKIE = config.NODE_ENV === 'production' ? '__Host-ig_refresh' : 'ig_refresh';
export const CSRF_COOKIE = 'ig_csrf';
export const SID_COOKIE = 'ig_sid';

const secure = config.NODE_ENV === 'production';
const base: CookieOptions = { secure, sameSite: 'lax', path: '/' };

export const csrfCookieDomain = (() => {
  if (config.NODE_ENV !== 'production') return undefined;
  try {
    const hostname = new URL(config.domain_url).hostname;
    if (hostname.endsWith('optimaconnect.in')) return '.optimaconnect.in';
    return hostname;
  } catch {
    return undefined;
  }
})();

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string, existingSid?: string): string {
  const csrfToken = crypto.randomBytes(32).toString('base64url');
  res.cookie(ACCESS_COOKIE, accessToken, { ...base, httpOnly: true, maxAge: 24 * 60 * 60 * 1000 });
  res.cookie(REFRESH_COOKIE, refreshToken, { ...base, httpOnly: true, maxAge: 30 * 24 * 60 * 60 * 1000 });

  // FIX 1: Enforce ig_sid session cookie as HttpOnly + Secure + SameSite=Lax (anti-XSS hijacking)
  const sessionId = existingSid && existingSid.length >= 8 ? existingSid : crypto.randomUUID();
  res.cookie(SID_COOKIE, sessionId, {
    ...base,
    ...(csrfCookieDomain ? { domain: csrfCookieDomain } : {}),
    httpOnly: true,
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });

  res.cookie(CSRF_COOKIE, csrfToken, {
    ...base,
    ...(csrfCookieDomain ? { domain: csrfCookieDomain } : {}),
    httpOnly: false,
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });

  res.setHeader('X-CSRF-Token', csrfToken);

  return csrfToken;
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, base);
  res.clearCookie(REFRESH_COOKIE, base);
  res.clearCookie(CSRF_COOKIE, {
    ...base,
    ...(csrfCookieDomain ? { domain: csrfCookieDomain } : {}),
  });

  res.clearCookie(CSRF_COOKIE, base);

  res.clearCookie('refreshToken', base);

  res.clearCookie(SID_COOKIE, {
    ...base,
    ...(csrfCookieDomain ? { domain: csrfCookieDomain } : {}),
    httpOnly: true,
  });
  res.clearCookie(SID_COOKIE, { ...base, httpOnly: true });
}
