import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { LocalSeoController } from './localSeo.controller';
import { LocalSeoValidation } from './localSeo.validation';

const router = express.Router();

/**
 * @route   GET /api/v1/marketing/local-seo/summary
 * @desc    Retrieve aggregate local SEO KPIs (GBP verification status, NAP issue count, total reviews, citation coverage %)
 * @access  Private (marketing role required)
 */
router.get('/summary', auth('marketing'), LocalSeoController.getSummary);

/**
 * @route   POST /api/v1/marketing/local-seo
 * @desc    Create and track a new directory listing or local citation
 * @access  Private (marketing role required)
 */
router.post(
  '/',
  auth('marketing'),
  validateRequest(LocalSeoValidation.createListingValidationSchema),
  LocalSeoController.createListing
);

/**
 * @route   GET /api/v1/marketing/local-seo
 * @desc    Retrieve all tracked local business citations and directory listings
 * @access  Private (marketing role required)
 */
router.get('/', auth('marketing'), LocalSeoController.getAllListings);

/**
 * @route   PUT /api/v1/marketing/local-seo/:id
 * @desc    Update directory listing attributes, NAP status, or audit details
 * @access  Private (marketing role required)
 */
router.put(
  '/:id',
  auth('marketing'),
  validateRequest(LocalSeoValidation.updateListingValidationSchema),
  LocalSeoController.updateListing
);

/**
 * @route   DELETE /api/v1/marketing/local-seo/:id
 * @desc    Move a local listing to Trash (with activity logging) and delete from active database
 * @access  Private (marketing role required)
 */
router.delete('/:id', auth('marketing'), LocalSeoController.deleteListing);

export const LocalSeoRoutes = router;

