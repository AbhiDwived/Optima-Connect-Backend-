import express from 'express';
import { auth } from '../../../middlewares/auth';
import { IntegrationController } from './integration.controller';

const router = express.Router();

/**
 * GET /api/v1/marketing/integrations/connections
 * Lists all external marketing and advertising data provider connections
 * and their operational sync statuses.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/connections', auth('marketing'), IntegrationController.getConnections);

/**
 * GET /api/v1/marketing/integrations/free-tools
 * Retrieves a curated directory of free SEO, backlink, keyword, and schema validation tools.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/free-tools', auth('marketing'), IntegrationController.getFreeToolsReference);

export const IntegrationRoutes = router;
