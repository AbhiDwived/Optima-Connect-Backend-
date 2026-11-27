import { NextFunction, Request, Response } from 'express';

export const addSellerFilter = (req: Request, res: Response, next: NextFunction) => {
  const userRole = req.user?.role;
  const userEmail = req.user?.email;

  if (userRole === 'seller') {
    req.query.sellerEmail = userEmail;
  }

  next();
};