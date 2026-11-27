import express from 'express';
import { auth } from '../../../middlewares/auth';
import { SeoPhaseController } from './seoPhase.controller';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/seo-phase
 * Purpose: Retrieve the ordered roadmap of all SEO phases along with timing labels and descriptions.
 * Access Control: Restricted strictly to 'marketing' role (and superAdmin/admin as configured in auth middleware).
 * Returns: Sorted list of SEO execution milestones (ordered ascending by phase number).
 */
router.get('/', auth('marketing'), SeoPhaseController.getAllPhases);

export const SeoPhaseRoutes = router;

