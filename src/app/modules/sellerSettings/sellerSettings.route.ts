import express from 'express';
import { SellerSettingsController } from './sellerSettings.controller';
import authenticate from '../../middlewares/authenticate';
import adminMiddleware from '../../middlewares/adminAuthorization';

const router = express.Router();

/**
 * Route: GET /api/v1/seller-settings
 * Description: Retrieves global seller monetization settings (subscription and commission toggles).
 *              Used by seller registration and onboarding flows to display eligible pricing models.
 * Access / Role: Authenticated user (buyer, seller, or admin).
 * Middleware: authenticate
 */
router.get('/', authenticate, SellerSettingsController.getSettings);

/**
 * Route: PATCH /api/v1/seller-settings
 * Description: Modifies platform-wide seller monetization toggles (enabling or disabling subscription
 *              plans or commission deductions across the marketplace).
 * Access / Role: Authenticated Admin only.
 * Middleware: authenticate, adminMiddleware
 */
router.patch('/', authenticate, adminMiddleware, SellerSettingsController.updateSettings);

export const SellerSettingsRoutes = router;