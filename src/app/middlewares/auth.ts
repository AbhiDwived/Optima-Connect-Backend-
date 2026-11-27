/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextFunction, Request, Response } from 'express';
import catchAsync from '../utils/catchAsync';
import httpStatus from 'http-status';
import AppError from '../errors/AppError';
import { USER_ROLE } from '../modules/user/user.constants';
import { extractToken, verifyAccessToken, findUserByEmail } from './authCore';

export const auth = (...requiredRoles: (keyof typeof USER_ROLE)[]) => {
	return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
		const token = extractToken(req);

		if (!token) {
			return next(
				new AppError(
					httpStatus.UNAUTHORIZED,
					'You have no access to this route',
				),
			);
		}

		try {
			const verifiedToken = verifyAccessToken(token);

			const { role, email } = verifiedToken;
			const user = await findUserByEmail(email);
			if (!user) {
				return next(new AppError(httpStatus.NOT_FOUND, 'User not found'));
			}

			if (role !== USER_ROLE.admin && !requiredRoles.includes(role as keyof typeof USER_ROLE)) {
				return res.status(httpStatus.FORBIDDEN).json({
					success: false,
					statusCode: httpStatus.FORBIDDEN,
					message: 'You have no access to this route',
				});
			}
			(req as any).user = user;
			next();
		} catch  {
			return next(new AppError(httpStatus.UNAUTHORIZED, 'Invalid token'));
		}
	});
};