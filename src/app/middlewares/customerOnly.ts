import { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';
import { hasRole } from './roleGate';

const customerOnly = (req: Request, res: Response, next: NextFunction) => {
  if (!hasRole(req, ['user'])) {
    return res.status(httpStatus.FORBIDDEN).json({
      success: false,
      statusCode: httpStatus.FORBIDDEN,
      message: 'Only customers can purchase products'
    });
  }
  next();
};

export default customerOnly;