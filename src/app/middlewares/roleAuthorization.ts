import { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';
import { JwtPayload } from 'jsonwebtoken';
import AppError from '../errors/AppError';
import { TUserRole } from '../modules/user/user.interface';
import catchAsync from '../utils/catchAsync';
import { extractToken, verifyAccessToken, findUserByEmail } from './authCore';

const roleAuthorization = (...requiredRoles: TUserRole[]) => {
  return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const token = extractToken(req);

    if (!token) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'You are not authorized!');
    }

    let decoded: JwtPayload;
    try {
      decoded = verifyAccessToken(token);
    } catch  {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Invalid or expired token');
    }
    const { email, role } = decoded;

    const user = await findUserByEmail(email, { excludePassword: true });

    if (!user) {
      throw new AppError(httpStatus.NOT_FOUND, 'This user is not found!');
    }

    if (!requiredRoles.includes(role)) {
      throw new AppError(
        httpStatus.UNAUTHORIZED,
        'You do not have permission to access this resource!'
      );
    }

    req.user = user;
    next();
  });
};

export default roleAuthorization;