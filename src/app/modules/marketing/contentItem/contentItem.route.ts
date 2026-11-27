import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { ContentItemController } from './contentItem.controller';
import { ContentItemValidation } from './contentItem.validation';

const router = express.Router();

/**
 * @route   GET /api/v1/marketing/content-items/summary
 * @desc    Retrieve aggregate editorial KPIs (planned count, linked blog count, niche rework flags)
 * @access  Private (marketing role required)
 */
router.get('/summary', auth('marketing'), ContentItemController.getSummary);

/**
 * @route   GET /api/v1/marketing/content-items/buying-guide-coverage
 * @desc    Calculate coverage percentage and published count for strategic B2B buying guides
 * @access  Private (marketing role required)
 */
router.get('/buying-guide-coverage', auth('marketing'), ContentItemController.getBuyingGuideCoverage);

/**
 * @route   POST /api/v1/marketing/content-items
 * @desc    Create a new content item plan, optionally instantiating a linked draft Blog post immediately
 * @access  Private (marketing role required)
 */
router.post(
  '/',
  auth('marketing'),
  validateRequest(ContentItemValidation.createItemValidationSchema),
  ContentItemController.createItem
);

/**
 * @route   GET /api/v1/marketing/content-items
 * @desc    Retrieve all content items joined with linked blog post publishing metadata
 * @access  Private (marketing role required)
 */
router.get('/', auth('marketing'), ContentItemController.getAllItems);

/**
 * @route   PUT /api/v1/marketing/content-items/:id
 * @desc    Update content item properties and track field changes in the immutable revision log
 * @access  Private (marketing role required)
 */
router.put('/:id', auth('marketing'), ContentItemController.updateItem);

/**
 * @route   GET /api/v1/marketing/content-items/:id/revisions
 * @desc    Retrieve the audit revision history for a specific content item
 * @access  Private (marketing role required)
 */
router.get('/:id/revisions', auth('marketing'), ContentItemController.getRevisions);

/**
 * @route   GET /api/v1/marketing/content-items/:id/scores
 * @desc    Compute automated readability, SEO density, headings, links, and content freshness heuristics
 * @access  Private (marketing role required)
 */
router.get('/:id/scores', auth('marketing'), ContentItemController.getItemScores);

/**
 * @route   DELETE /api/v1/marketing/content-items/:id
 * @desc    Move a content item to Trash (with activity logging) and delete from active collection
 * @access  Private (marketing role required)
 */
router.delete('/:id', auth('marketing'), ContentItemController.deleteItem);

export const ContentItemRoutes = router;

