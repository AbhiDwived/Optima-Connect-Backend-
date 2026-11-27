import { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';
import AppError from '../errors/AppError';
import Product from '../modules/product/product.model';
import catchAsync from '../utils/catchAsync';

export const validateProductOwnership = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {

    const id = req.params.id || req.params.productId;
    const userEmail = req.user?.email;
    const userRole = req.user?.role;

    if (userRole === 'admin') {
      return next();
    }

    if (userRole === 'seller') {
      const product = await Product.findById(id);
      if (!product) {
        throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
      }

      if (product.sellerEmail !== userEmail) {
        throw new AppError(
          httpStatus.FORBIDDEN,
          'You can only modify your own products'
        );
      }

      return next();
    }

    throw new AppError(
      httpStatus.FORBIDDEN,
      'You are not authorized to modify products'
    );
  }
);