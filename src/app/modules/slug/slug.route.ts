import express from 'express';
import { SlugControllers } from './slug.controller';
import { auth } from '../../middlewares/auth';

const router = express.Router();

/**
 * POST /api/slug
 * Create a new taxonomy slug node.
 * Restricted to authenticated 'seller' and 'admin' users.
 * Binds creator to req.user._id and auto-generates lowercase URL slug.
 */
router.post(
  '/',
  auth('seller', 'admin'),
  SlugControllers.createSlug,
);

/**
 * GET /api/slug
 * Retrieve all taxonomy slug nodes.
 * Public endpoint used by frontend storefront for navigation bars, menus, and breadcrumbs.
 */
router.get('/', SlugControllers.getAllSlugs);

/**
 * PATCH /api/slug/:id/inner-slug
 * Append a child inner slug name to a parent slug node.
 * Restricted to 'seller' and 'admin'. Enforces author ownership for sellers.
 */
router.patch(
  '/:id/inner-slug',
  auth('seller', 'admin'),
  SlugControllers.addInnerSlug,
);

/**
 * PATCH /api/slug/:id
 * Update an existing slug node's name, description, innerSlugs, or status.
 * Automatically regenerates URL slug if name changes.
 * Restricted to 'seller' and 'admin'. Enforces author ownership for sellers.
 */
router.patch(
  '/:id',
  auth('seller', 'admin'),
  SlugControllers.updateSlug,
);

/**
 * DELETE /api/slug/:id
 * Permanently remove a slug node from the database.
 * Restricted to 'seller' and 'admin'. Enforces author ownership for sellers.
 */
router.delete('/:id', auth('seller', 'admin'), SlugControllers.deleteSlug);

export const SlugRoutes = router;