import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { BacklinkController } from './backlink.controller';
import { BacklinkValidation } from './backlink.validation';

const router = express.Router();

/**
 * @route   GET /api/v1/marketing/backlinks/summary
 * @desc    Retrieve high-level backlink portfolio metrics (referring domains, latest DR, toxic count, lost count)
 * @access  Private (marketing role required)
 */
router.get('/summary', auth('marketing'), BacklinkController.getSummary);

/**
 * @route   GET /api/v1/marketing/backlinks/disavow-export
 * @desc    Download standard Google Search Console formatted disavow text file for toxic/disavowed domains
 * @access  Private (marketing role required)
 */
router.get('/disavow-export', auth('marketing'), BacklinkController.getDisavowExport);

/**
 * @route   POST /api/v1/marketing/backlinks
 * @desc    Add a newly discovered or negotiated backlink into tracking
 * @access  Private (marketing role required)
 */
router.post(
  '/',
  auth('marketing'),
  validateRequest(BacklinkValidation.createBacklinkValidationSchema),
  BacklinkController.createBacklink
);

/**
 * @route   GET /api/v1/marketing/backlinks
 * @desc    Retrieve all tracked backlinks with optional filtering by status, linkType, or search query
 * @access  Private (marketing role required)
 */
router.get('/', auth('marketing'), BacklinkController.getAllBacklinks);

/**
 * @route   PUT /api/v1/marketing/backlinks/:id
 * @desc    Update backlink attributes, audit status changes, or edit outreach notes
 * @access  Private (marketing role required)
 */
router.put(
  '/:id',
  auth('marketing'),
  validateRequest(BacklinkValidation.updateBacklinkValidationSchema),
  BacklinkController.updateBacklink
);

/**
 * @route   DELETE /api/v1/marketing/backlinks/:id
 * @desc    Move a backlink record to Trash (with full audit trail) and remove from active tracking
 * @access  Private (marketing role required)
 */
router.delete('/:id', auth('marketing'), BacklinkController.deleteBacklink);

export const BacklinkRoutes = router;

