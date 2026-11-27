import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { KeywordController } from './keyword.controller';
import { KeywordValidation } from './keyword.validation';

const router = express.Router();

/**
 * @route   POST /api/v1/marketing/keywords
 * @desc    Create and track a new SEO keyword with metrics and SERP features
 * @access  Private (marketing role required)
 */
router.post(
  '/',
  auth('marketing'),
  validateRequest(KeywordValidation.createKeywordValidationSchema),
  KeywordController.createKeyword
);

/**
 * @route   GET /api/v1/marketing/keywords
 * @desc    Retrieve all tracked keywords with optional filters (intent, country, device, watchlist, search)
 * @access  Private (marketing role required)
 */
router.get('/', auth('marketing'), KeywordController.getAllKeywords);

/**
 * @route   GET /api/v1/marketing/keywords/summary
 * @desc    Retrieve high-level summary KPIs (total tracked, page 1 count, avg position, watchlist count)
 * @access  Private (marketing role required)
 */
router.get('/summary', auth('marketing'), KeywordController.getSummary);

/**
 * @route   GET /api/v1/marketing/keywords/cannibalization
 * @desc    Detect keyword cannibalization conflicts where multiple target URLs compete for the same query
 * @access  Private (marketing role required)
 */
router.get('/cannibalization', auth('marketing'), KeywordController.getCannibalization);

/**
 * @route   GET /api/v1/marketing/keywords/lost-new
 * @desc    Identify newly ranking keywords and keywords that dropped out of SERP rankings
 * @access  Private (marketing role required)
 */
router.get('/lost-new', auth('marketing'), KeywordController.getLostAndNew);

/**
 * @route   POST /api/v1/marketing/keywords/import
 * @desc    Bulk import keyword records from CSV or external SEO tool exports
 * @access  Private (marketing role required)
 */
router.post(
  '/import',
  auth('marketing'),
  validateRequest(KeywordValidation.bulkImportValidationSchema),
  KeywordController.bulkImport
);

/**
 * @route   PUT /api/v1/marketing/keywords/:id
 * @desc    Update keyword details, rank positions, or SEO notes
 * @access  Private (marketing role required)
 */
router.put(
  '/:id',
  auth('marketing'),
  validateRequest(KeywordValidation.updateKeywordValidationSchema),
  KeywordController.updateKeyword
);

/**
 * @route   PATCH /api/v1/marketing/keywords/:id/watchlist
 * @desc    Toggle watchlisted status for high-priority keyword monitoring
 * @access  Private (marketing role required)
 */
router.patch('/:id/watchlist', auth('marketing'), KeywordController.toggleWatchlist);

/**
 * @route   DELETE /api/v1/marketing/keywords/:id
 * @desc    Move a keyword to Trash (with full audit logging) and remove from active tracking
 * @access  Private (marketing role required)
 */
router.delete('/:id', auth('marketing'), KeywordController.deleteKeyword);

export const KeywordRoutes = router;

