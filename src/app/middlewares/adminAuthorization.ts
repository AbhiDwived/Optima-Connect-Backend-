
import { Request, Response, NextFunction } from 'express';
import { hasRole } from './roleGate';

const adminMiddleware = (req: Request, res: Response, next: NextFunction) => {
	if (!hasRole(req, ['admin'])) {
		return res.status(403).json({ message: 'Access forbidden: Admins only' });
	}
	next();
};

export default adminMiddleware;
