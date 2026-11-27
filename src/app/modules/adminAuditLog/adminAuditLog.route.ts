import express from 'express';
import authenticate from '../../middlewares/authenticate';
import adminMiddleware from '../../middlewares/adminAuthorization';
import { AdminAuditLogController } from './adminAuditLog.controller';

const router = express.Router();

// Get recent admin action logs (restricted: only logged-in admin can view)
router.get('/', authenticate, adminMiddleware, AdminAuditLogController.getAuditLog);

export const AdminAuditLogRoutes = router;
