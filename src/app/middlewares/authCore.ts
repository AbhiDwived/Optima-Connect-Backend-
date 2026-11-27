import { Request } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import config from '../config';
import { User } from '../modules/user/user.model';
import { ACCESS_COOKIE } from '../utils/authCookies';

/**
 * SECURITY ARCHITECTURE NOTE (Fix 2 - Server-Side Privilege Enforcement):
 * All buyer privileges (bulk pricing, credit terms, GST invoicing, checkout, administrative access)
 * strictly depend on the cryptographically signed JWT token (ACCESS_COOKIE / Authorization header)
 * and database User model lookups.
 * Client-side cookies like `ig_buyer_verified` are purely UI suppression hints on the frontend
 * and are NEVER trusted or evaluated by the backend for authorization.
 */

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
	if (!cookieHeader) return {};
	const cookies: Record<string, string> = {};
	cookieHeader.split(';').forEach((pair) => {
		const idx = pair.indexOf('=');
		if (idx > 0) {
			const key = pair.slice(0, idx).trim();
			const val = pair.slice(idx + 1).trim();
			try {
				cookies[key] = decodeURIComponent(val);
			} catch {
				cookies[key] = val;
			}
		}
	});
	return cookies;
}

export function extractToken(req: Request | Pick<Request, 'headers' | 'cookies'>): string | null {
	const reqWithCookies = req as { cookies?: Record<string, string>; headers?: Request['headers'] };
	const rawCookies = reqWithCookies.cookies && Object.keys(reqWithCookies.cookies).length > 0
		? reqWithCookies.cookies
		: parseCookieHeader(reqWithCookies.headers?.cookie);

	const cookieToken =
		rawCookies?.[ACCESS_COOKIE] ||
		rawCookies?.['__Host-ig_access'] ||
		rawCookies?.ig_access ||
		rawCookies?.accessToken ||
		rawCookies?.token;

	if (cookieToken && cookieToken !== 'cookie-session' && cookieToken !== 'undefined' && cookieToken !== 'null') {
		return cookieToken;
	}

	const header = reqWithCookies.headers?.authorization;
	if (!header) return null;
	const match = header.match(/^Bearer\s+(.+)$/i);
	if (!match) return null;
	const token = match[1]?.trim() ?? null;
	if (!token || token === 'cookie-session' || token === 'undefined' || token === 'null') {
		return null;
	}
	return token;
}

export function extractBearerToken(req: Request | Pick<Request, 'headers'>): string | null {
	return extractToken(req as Request);
}

export function verifyAccessToken(token: string): JwtPayload {
	return jwt.verify(token, config.jwt_access_secret as string) as JwtPayload;
}

export async function findUserByEmail(email: string, options: { excludePassword?: boolean } = {}) {
	const query = User.findOne({ email });
	if (options.excludePassword) {
		query.select('-password');
	}
	return query;
}
