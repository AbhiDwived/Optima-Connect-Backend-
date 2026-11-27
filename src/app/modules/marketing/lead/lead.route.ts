import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { LeadController } from './lead.controller';
import { LeadValidation } from './lead.validation';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/lead/summary
 * Purpose: Retrieve pipeline summary metrics (total leads, breakdown by stage, and new leads this week).
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/summary', auth('marketing'), LeadController.getSummary);

/**
 * Route: POST /api/v1/marketing/lead
 * Purpose: Manually create a new CRM lead.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing'), validateRequest(createLeadValidationSchema).
 */
router.post(
  '/',
  auth('marketing'),
  validateRequest(LeadValidation.createLeadValidationSchema),
  LeadController.createLead
);

/**
 * Route: GET /api/v1/marketing/lead
 * Purpose: Retrieve leads with support for filtering by stage, source type, and text search.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/', auth('marketing'), LeadController.getAllLeads);

/**
 * Route: GET /api/v1/marketing/lead/:id
 * Purpose: Retrieve complete profile and activity interaction timeline of a specific lead.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/:id', auth('marketing'), LeadController.getLeadDetail);

/**
 * Route: PUT /api/v1/marketing/lead/:id
 * Purpose: Update lead profile details or advance/regress pipeline stages.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing'), validateRequest(updateLeadValidationSchema).
 */
router.put(
  '/:id',
  auth('marketing'),
  validateRequest(LeadValidation.updateLeadValidationSchema),
  LeadController.updateLead
);

/**
 * Route: DELETE /api/v1/marketing/lead/:id
 * Purpose: Soft-delete a lead by moving its snapshot to the trash collection.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.delete('/:id', auth('marketing'), LeadController.deleteLead);

/**
 * Route: POST /api/v1/marketing/lead/:id/activities
 * Purpose: Append an interaction note (call, email, WhatsApp) or follow-up reminder to a lead.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing'), validateRequest(addActivityValidationSchema).
 */
router.post(
  '/:id/activities',
  auth('marketing'),
  validateRequest(LeadValidation.addActivityValidationSchema),
  LeadController.addActivity
);

export const LeadRoutes = router;

