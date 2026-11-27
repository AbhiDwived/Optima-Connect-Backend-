import express from 'express';
import { validateHSN, getAllHSNCodes } from './hsn.controller';

const router = express.Router();

/**
 * GET /validate/:hsnCode
 * Allowed roles: Public (sellers, buyers, admins).
 * Action: Validates a commodity HSN code and returns its official description and statutory GST rate.
 */
router.get('/validate/:hsnCode', validateHSN);

/**
 * GET /all
 * Allowed roles: Public (sellers, admins).
 * Action: Retrieves all active HSN codes to populate category and tax dropdowns during product listing.
 */
router.get('/all', getAllHSNCodes);

export const HSNRoutes = router;