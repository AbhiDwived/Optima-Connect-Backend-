import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { MarketplaceSeoController } from './marketplaceSeo.controller';
import { MarketplaceSeoValidation } from './marketplaceSeo.validation';

const router = express.Router();

/**
 * @route   GET /api/v1/marketing/marketplace-seo/summary
 * @desc    Retrieve high-level marketplace SEO KPIs (indexed categories, schema coverage %, RFQ counts)
 * @access  Private (marketing role required)
 */
router.get('/summary', auth('marketing'), MarketplaceSeoController.getSummary);

/**
 * @route   GET /api/v1/marketing/marketplace-seo/product-quality
 * @desc    Analyze catalog data quality, detecting products missing brands, images, or descriptions
 * @access  Private (marketing role required)
 */
router.get('/product-quality', auth('marketing'), MarketplaceSeoController.getProductDataQuality);

/**
 * @route   GET /api/v1/marketing/marketplace-seo/rfq-stats
 * @desc    Retrieve B2B Request For Quote (RFQ / Inquiry) conversion numbers and top targeted products
 * @access  Private (marketing role required)
 */
router.get('/rfq-stats', auth('marketing'), MarketplaceSeoController.getRfqStats);

/**
 * @route   POST /api/v1/marketing/marketplace-seo/surfaces
 * @desc    Register a new marketplace surface layout template for SEO tracking
 * @access  Private (marketing role required)
 */
router.post(
  '/surfaces',
  auth('marketing'),
  validateRequest(MarketplaceSeoValidation.createSurfaceValidationSchema),
  MarketplaceSeoController.createSurface
);

/**
 * @route   GET /api/v1/marketing/marketplace-seo/surfaces
 * @desc    Retrieve all tracked marketplace surfaces with optional filtering by surfaceType
 * @access  Private (marketing role required)
 */
router.get('/surfaces', auth('marketing'), MarketplaceSeoController.getAllSurfaces);

/**
 * @route   PUT /api/v1/marketing/marketplace-seo/surfaces/:id
 * @desc    Update surface attributes, schema status, or indexing directives
 * @access  Private (marketing role required)
 */
router.put('/surfaces/:id', auth('marketing'), MarketplaceSeoController.updateSurface);

/**
 * @route   DELETE /api/v1/marketing/marketplace-seo/surfaces/:id
 * @desc    Delete a marketplace surface record from tracking
 * @access  Private (marketing role required)
 */
router.delete('/surfaces/:id', auth('marketing'), MarketplaceSeoController.deleteSurface);

export const MarketplaceSeoRoutes = router;

