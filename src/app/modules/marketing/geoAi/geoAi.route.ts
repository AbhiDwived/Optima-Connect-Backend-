import express from 'express';
import multer from 'multer';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { GeoAiController } from './geoAi.controller';
import { GeoAiValidation } from './geoAi.validation';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

/**
 * Route: GET /api/v1/marketing/geo-ai/summary
 * Purpose: Retrieve aggregate GEO metrics (total audits, mention rates, engine breakdowns, citation share).
 * Access Control: Restricted to 'marketing' role (and superAdmin/admin).
 */
router.get('/summary', auth('marketing'), GeoAiController.getSummary);

/**
 * Route: POST /api/v1/marketing/geo-ai/upload-screenshot
 * Purpose: Upload verification screenshot evidence (max 5MB) documenting an AI engine's answer.
 * Access Control: Restricted to 'marketing' role.
 */
router.post('/upload-screenshot', auth('marketing'), upload.single('file'), GeoAiController.uploadScreenshot);

/**
 * Route: POST /api/v1/marketing/geo-ai/checks
 * Purpose: Log an individual AI visibility audit check for a query and engine.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates payload using `createCheckValidationSchema`.
 */
router.post(
  '/checks',
  auth('marketing'),
  validateRequest(GeoAiValidation.createCheckValidationSchema),
  GeoAiController.createCheck
);

/**
 * Route: GET /api/v1/marketing/geo-ai/checks
 * Purpose: Fetch all visibility checks ordered by audit timestamp.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/checks', auth('marketing'), GeoAiController.getAllChecks);

/**
 * Route: DELETE /api/v1/marketing/geo-ai/checks/:id
 * Purpose: Delete an individual AI visibility audit check.
 * Access Control: Restricted to 'marketing' role.
 */
router.delete('/checks/:id', auth('marketing'), GeoAiController.deleteCheck);

/**
 * Route: POST /api/v1/marketing/geo-ai/prompts
 * Purpose: Add a standardized testing query to the reusable GEO prompt library.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates prompt and engine via `createPromptValidationSchema`.
 */
router.post(
  '/prompts',
  auth('marketing'),
  validateRequest(GeoAiValidation.createPromptValidationSchema),
  GeoAiController.createPromptLibraryItem
);

/**
 * Route: GET /api/v1/marketing/geo-ai/prompts
 * Purpose: Retrieve all curated prompt templates from the library.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/prompts', auth('marketing'), GeoAiController.getPromptLibrary);

/**
 * Route: DELETE /api/v1/marketing/geo-ai/prompts/:id
 * Purpose: Remove a prompt template from the library.
 * Access Control: Restricted to 'marketing' role.
 */
router.delete('/prompts/:id', auth('marketing'), GeoAiController.deletePromptLibraryItem);

/**
 * Route: POST /api/v1/marketing/geo-ai/recommendations
 * Purpose: Log an actionable optimization task derived from a visibility audit.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates recommendation via `createRecommendationValidationSchema`.
 */
router.post(
  '/recommendations',
  auth('marketing'),
  validateRequest(GeoAiValidation.createRecommendationValidationSchema),
  GeoAiController.createRecommendation
);

/**
 * Route: GET /api/v1/marketing/geo-ai/recommendations
 * Purpose: Retrieve all GEO optimization recommendation records.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/recommendations', auth('marketing'), GeoAiController.getRecommendations);

/**
 * Route: PUT /api/v1/marketing/geo-ai/recommendations/:id
 * Purpose: Update recommendation status ('open' | 'actioned') or recommendation text.
 * Access Control: Restricted to 'marketing' role.
 */
router.put('/recommendations/:id', auth('marketing'), GeoAiController.updateRecommendation);

export const GeoAiRoutes = router;

