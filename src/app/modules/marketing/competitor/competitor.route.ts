import express from 'express';
import multer from 'multer';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { CompetitorController } from './competitor.controller';
import { CompetitorValidation } from './competitor.validation';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

/**
 * @route   GET /api/v1/marketing/competitors/summary
 * @desc    Retrieve competitor benchmarking KPIs (total monitored, stale audit count, total keyword gaps)
 * @access  Private (marketing role required)
 */
router.get('/summary', auth('marketing'), CompetitorController.getSummary);

/**
 * @route   POST /api/v1/marketing/competitors/upload-screenshot
 * @desc    Upload a competitor landing page or ad screenshot to AWS S3 storage
 * @access  Private (marketing role required)
 */
router.post('/upload-screenshot', auth('marketing'), upload.single('file'), CompetitorController.uploadScreenshot);

/**
 * @route   POST /api/v1/marketing/competitors
 * @desc    Register a new competitor domain for organic search and catalog benchmarking
 * @access  Private (marketing role required)
 */
router.post(
  '/',
  auth('marketing'),
  validateRequest(CompetitorValidation.createCompetitorValidationSchema),
  CompetitorController.createCompetitor
);

/**
 * @route   GET /api/v1/marketing/competitors
 * @desc    Retrieve all tracked competitors with automated stale-audit flags (90-day threshold)
 * @access  Private (marketing role required)
 */
router.get('/', auth('marketing'), CompetitorController.getAllCompetitors);

/**
 * @route   PUT /api/v1/marketing/competitors/:id
 * @desc    Update competitor intelligence, organic traffic estimates, and keyword gap matrices
 * @access  Private (marketing role required)
 */
router.put('/:id', auth('marketing'), CompetitorController.updateCompetitor);

/**
 * @route   POST /api/v1/marketing/competitors/:id/spot-checks
 * @desc    Log a new page spot-check verifying competitor page indexation or catalog modifications
 * @access  Private (marketing role required)
 */
router.post('/:id/spot-checks', auth('marketing'), CompetitorController.addPageSpotCheck);

/**
 * @route   DELETE /api/v1/marketing/competitors/:id
 * @desc    Move a competitor record to Trash (with full audit logging) and remove from active tracking
 * @access  Private (marketing role required)
 */
router.delete('/:id', auth('marketing'), CompetitorController.deleteCompetitor);

export const CompetitorRoutes = router;

