import { Request } from 'express';

export function hasRole(req: Request, allowedRoles: string[]): boolean {
	return allowedRoles.includes(req.user?.role);
}
