import express from 'express';
import { auth } from '../../../middlewares/auth';
import { SearchController } from './search.controller';

const router = express.Router();

/**
 * GET /api/v1/marketing/search?q=:query
 * Global command palette search endpoint across marketing modules:
 * SEO tasks, tracked keywords, backlinks, campaigns, leads, competitors, and content items.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/', auth('marketing'), SearchController.globalSearch);

export const SearchRoutes = router;
