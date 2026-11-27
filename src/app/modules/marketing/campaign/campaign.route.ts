import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { CampaignController } from './campaign.controller';
import { CampaignValidation } from './campaign.validation';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/campaign/summary
 * Purpose: Retrieve cumulative ad spend, generated sales, average ROAS, and channel breakdown.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/summary', auth('marketing'), CampaignController.getSummary);

/**
 * Route: POST /api/v1/marketing/campaign
 * Purpose: Create a new marketing campaign record with spend and performance metrics.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing'), validateRequest(createCampaignValidationSchema).
 */
router.post(
  '/',
  auth('marketing'),
  validateRequest(CampaignValidation.createCampaignValidationSchema),
  CampaignController.createCampaign
);

/**
 * Route: GET /api/v1/marketing/campaign
 * Purpose: Query campaigns with optional filtering by channel and date range.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/', auth('marketing'), CampaignController.getAllCampaigns);

/**
 * Route: PUT /api/v1/marketing/campaign/:id
 * Purpose: Update metrics, dates, or details of an existing campaign.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing'), validateRequest(updateCampaignValidationSchema).
 */
router.put(
  '/:id',
  auth('marketing'),
  validateRequest(CampaignValidation.updateCampaignValidationSchema),
  CampaignController.updateCampaign
);

/**
 * Route: DELETE /api/v1/marketing/campaign/:id
 * Purpose: Soft-delete a campaign by archiving it into the trash collection.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.delete('/:id', auth('marketing'), CampaignController.deleteCampaign);

export const CampaignRoutes = router;

