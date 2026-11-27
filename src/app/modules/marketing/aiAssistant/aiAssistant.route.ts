import express from 'express';
import { auth } from '../../../middlewares/auth';
import { AiAssistantController } from './aiAssistant.controller';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/ai-assistant/summary
 * Purpose: Retrieve count metrics of unresolved ('open') versus completed ('actioned') recommendations.
 * Access Control: Restricted to 'marketing' role (and superAdmin/admin).
 */
router.get('/summary', auth('marketing'), AiAssistantController.getSummary);

/**
 * Route: POST /api/v1/marketing/ai-assistant/scan
 * Purpose: Trigger an on-demand background scan across rank drops, traffic drops, low products, and stale content.
 * Access Control: Restricted to 'marketing' role.
 */
router.post('/scan', auth('marketing'), AiAssistantController.runScan);

/**
 * Route: GET /api/v1/marketing/ai-assistant
 * Purpose: Retrieve a list of AI recommendations with optional status filtering ('open' | 'actioned').
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/', auth('marketing'), AiAssistantController.getRecommendations);

/**
 * Route: PATCH /api/v1/marketing/ai-assistant/:id/status
 * Purpose: Mark an AI recommendation as 'actioned' or reopen it as 'open'.
 * Access Control: Restricted to 'marketing' role.
 */
router.patch('/:id/status', auth('marketing'), AiAssistantController.updateStatus);

export const AiAssistantRoutes = router;

