import { NextFunction, Request, Response } from 'express';

export const addOrderFilter = (req: Request, res: Response, next: NextFunction) => {
  const userRole = req.user?.role;
  const userEmail = req.user?.email;

  if (userRole === 'user') {
    req.query.userEmail = userEmail;
  }
  // Sellers can only see orders for their products
  else if (userRole === 'seller') {
    req.query.sellerEmail = userEmail;
  }

  next();
};