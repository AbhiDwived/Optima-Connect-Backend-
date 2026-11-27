import express from 'express';
import { HomepageController } from './homepage.controller';

const router = express.Router();

/**
 * GET /api/v1/homepage (or /api/homepage)
 * Aggregated endpoint returning all hero banners, top categories, brands,
 * new arrivals, featured products, top sellers, blogs, and category showcases
 * in a single request with CDN & in-memory caching.
 */
router.get('/', HomepageController.getHomepageData);

export const HomepageRoutes = router;
