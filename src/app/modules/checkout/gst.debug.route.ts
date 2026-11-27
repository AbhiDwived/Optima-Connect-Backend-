import express, { NextFunction, Request, Response } from 'express';
import { GSTDebugController } from './gst.debug.controller';
import authenticate from '../../middlewares/authenticate';
import adminMiddleware from '../../middlewares/adminAuthorization';
import config from '../../config';

const router = express.Router();

/**
 * Security guard: Blocks the tax test endpoint in production environments to avoid exposure.
 */
const blockInProduction = (req: Request, res: Response, next: NextFunction) => {
  if (config.NODE_ENV === 'production') {
    return res.status(404).json({ success: false, message: 'Not found' });
  }
  next();
};

/**
 * POST /test-gst
 * Allowed roles: Authenticated admin only in non-production environments.
 * Action: Tests GST calculation outcomes and intrastate vs interstate tax breakdowns.
 */
router.post('/test-gst', blockInProduction, authenticate, adminMiddleware, GSTDebugController.testGSTCalculation);

export const GSTDebugRoutes = router;