import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { ReportController } from './report.controller';
import { ReportValidation } from './report.validation';

const router = express.Router();

/**
 * POST /api/v1/marketing/reports/templates
 * Creates a reusable marketing report configuration blueprint.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.post(
  '/templates',
  auth('marketing'),
  validateRequest(ReportValidation.createTemplateValidationSchema),
  ReportController.createTemplate
);

/**
 * GET /api/v1/marketing/reports/templates
 * Lists all saved report templates ordered newest first.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/templates', auth('marketing'), ReportController.getTemplates);

/**
 * DELETE /api/v1/marketing/reports/templates/:id
 * Soft-deletes a report template and archives a copy into the Trash collection.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.delete('/templates/:id', auth('marketing'), ReportController.deleteTemplate);

/**
 * POST /api/v1/marketing/reports/generate
 * Compiles a live snapshot aggregating tasks, keywords, traffic, and backlinks.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.post(
  '/generate',
  auth('marketing'),
  validateRequest(ReportValidation.generateReportValidationSchema),
  ReportController.generateReport
);

/**
 * GET /api/v1/marketing/reports/snapshots
 * Returns the historical catalog of previously generated report snapshots.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/snapshots', auth('marketing'), ReportController.getSnapshots);

/**
 * GET /api/v1/marketing/reports/snapshots/:id
 * Retrieves a specific historical report snapshot by its ID.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/snapshots/:id', auth('marketing'), ReportController.getSnapshot);

/**
 * DELETE /api/v1/marketing/reports/snapshots/:id
 * Permanently deletes a historical report snapshot record.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.delete('/snapshots/:id', auth('marketing'), ReportController.deleteSnapshot);

/**
 * GET /api/v1/marketing/reports/snapshots/:id/export?format=json|csv|html|pdf|xlsx|pptx
 * Streams the report snapshot formatted as a download (JSON, CSV, HTML, PDFKit, Excel, PowerPoint).
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/snapshots/:id/export', auth('marketing'), ReportController.exportSnapshot);

/**
 * POST /api/v1/marketing/reports/snapshots/:id/share
 * Generates an unguessable 24-byte crypto random share token for external stakeholder access.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.post('/snapshots/:id/share', auth('marketing'), ReportController.createShareLink);

/**
 * DELETE /api/v1/marketing/reports/snapshots/:id/share
 * Revokes external public sharing access by clearing the share token.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.delete('/snapshots/:id/share', auth('marketing'), ReportController.revokeShareLink);

/**
 * GET /api/v1/marketing/reports/shared/:token
 * Public unauthenticated endpoint allowing clients with a valid share token to view the snapshot.
 */
router.get('/shared/:token', ReportController.getSharedSnapshot);

export const ReportRoutes = router;
