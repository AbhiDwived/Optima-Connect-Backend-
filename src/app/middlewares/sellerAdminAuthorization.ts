
import { Request, Response, NextFunction } from 'express';
import { hasRole } from './roleGate';

const sellerAdminMiddleware = (req: Request, res: Response, next: NextFunction) => {

	if (!hasRole(req, ['seller', 'admin'])) {
		return res.status(403).json({ message: 'Access forbidden: sellers only/admin only' });
	}
	next();
};

export default sellerAdminMiddleware;
