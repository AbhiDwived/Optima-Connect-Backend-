import { Request, Response, NextFunction } from 'express';
import { JwtPayload } from 'jsonwebtoken';
import config from '../config';
import { verifyAccessToken, findUserByEmail, extractToken } from './authCore';
import { User } from '../modules/user/user.model';
import logger from '../utils/logger';

const authenticate = async (req: Request, res: Response, next: NextFunction) => {
	try {
		const token = extractToken(req);

		if (!token) {
			logger.debug(`❌ Authentication failed: No token provided [${req.method} ${req.originalUrl || req.url}]`);
			return res.status(401).json({
				success: false,
				message: 'No authorization token provided'
			});
		}

		let decoded: JwtPayload;
		try {
			decoded = verifyAccessToken(token);
			logger.debug('✅ Token verified successfully for email:', decoded.email);
		} catch (err: unknown) {
			const jwtError = err as { name?: string; message?: string; expiredAt?: Date };

			logger.debug('🔍 Debugging failed token...');

			if (jwtError.name === 'TokenExpiredError') {
				logger.debug('❌ Authentication failed: Token expired at', jwtError.expiredAt);
				return res.status(401).json({
					success: false,
					message: 'Token expired',
					expiredAt: jwtError.expiredAt
				});
			} else if (jwtError.name === 'JsonWebTokenError') {
				logger.debug('❌ Authentication failed: Invalid token -', jwtError.message);
				return res.status(401).json({
					success: false,
					message: 'Invalid token',
					error: jwtError.message
				});
			} else {
				logger.debug('❌ Authentication failed: JWT verification error -', jwtError.message);
				return res.status(401).json({
					success: false,
					message: 'Token verification failed',
					error: jwtError.message
				});
			}
		}

		const user = await findUserByEmail(decoded.email, { excludePassword: true });

		if (!user) {
			logger.debug('❌ Authentication failed: User not found for email:', decoded.email);
			return res.status(401).json({
				success: false,
				message: 'User not found. Token may be invalid or user may have been deleted.'
			});
		}

		// Continuous Activity Tracking: Update lastActiveAt throttled (max once per 60s)
		const now = Date.now();
		const lastActiveTime = user.lastActiveAt ? new Date(user.lastActiveAt).getTime() : 0;
		if (now - lastActiveTime > 60 * 1000) {
			User.updateOne({ _id: user._id }, { $set: { lastActiveAt: new Date(now) } }).catch(() => {});
		}

		logger.debug('✅ User authenticated successfully:', user.email, '- Role:', user.role);

		req.user = user;
		next();
	} catch (err: unknown) {
		logger.error('❌ Unexpected authentication error:', (err as Error).message);
		return res.status(401).json({
			success: false,
			message: 'Authentication failed',
			error: config.NODE_ENV === 'development' ? (err as Error).message : undefined
		});
	}
};

export default authenticate;
