import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { SegmentationController } from './segmentation.controller';
import { SegmentationValidation } from './segmentation.validation';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/segmentation/summary
 * Purpose: Retrieve total unique tagged buyers and segment population distribution.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/summary', auth('marketing'), SegmentationController.getSummary);

/**
 * Route: POST /api/v1/marketing/segmentation/recompute
 * Purpose: Trigger an automated recalculation of behavioral segments (VIP, repeat, inactive) from order history.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.post('/recompute', auth('marketing'), SegmentationController.recompute);

/**
 * Route: POST /api/v1/marketing/segmentation/tags
 * Purpose: Manually assign a B2B business classification tag (e.g. distributor, wholesaler) to a customer.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing'), validateRequest(setBusinessTypeTagValidationSchema).
 */
router.post(
  '/tags',
  auth('marketing'),
  validateRequest(SegmentationValidation.setBusinessTypeTagValidationSchema),
  SegmentationController.setBusinessTypeTag
);

/**
 * Route: GET /api/v1/marketing/segmentation/tags
 * Purpose: Query customer segment tags with optional filtering by segment name.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/tags', auth('marketing'), SegmentationController.getTags);

export const SegmentationRoutes = router;

