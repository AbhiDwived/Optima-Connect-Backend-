import express from 'express';
import { SubSlugControllers } from './subslug.controller';
import { auth } from '../../middlewares/auth';

const router = express.Router();

/**
 * POST /api/subslug
 * Create a new second-tier SubSlug nested under a parent category.
 * Restricted to authenticated 'seller' and 'admin' roles.
 * Automatically resolves slug collisions under the same parent.
 */
router.post(
  '/',
  auth('seller', 'admin'),
  SubSlugControllers.createSubSlug,
);

/**
 * GET /api/subslug
 * Retrieve all second-tier SubSlugs across the catalog.
 * Publicly accessible to populate storefront navigation menus and breadcrumbs.
 */
router.get('/', SubSlugControllers.getAllSubSlugs);

/**
 * GET /api/subslug/parent/:slugId
 * Retrieve all SubSlugs belonging to a specific parent Slug ID.
 * Publicly accessible to render sub-category navigation panels when a top-level category is viewed.
 */
router.get('/parent/:slugId', SubSlugControllers.getSubSlugsByParent);

/**
 * PATCH /api/subslug/:id/inner-subslug
 * Append an inner sub-slug label to an existing SubSlug document.
 * Restricted to 'seller' and 'admin'. Enforces author ownership for sellers.
 */
router.patch(
  '/:id/inner-subslug',
  auth('seller', 'admin'),
  SubSlugControllers.addInnerSubSlug,
);

/**
 * PATCH /api/subslug/:id
 * Update an existing SubSlug's name, description, parentSlug, innerSubSlugs, or status.
 * Regenerates URL slug if name changes.
 * Restricted to 'seller' and 'admin'. Enforces author ownership for sellers.
 */
router.patch(
  '/:id',
  auth('seller', 'admin'),
  SubSlugControllers.updateSubSlug,
);

/**
 * DELETE /api/subslug/:id
 * Permanently delete a SubSlug document.
 * Restricted to 'seller' and 'admin'. Enforces author ownership for sellers.
 */
router.delete('/:id', auth('seller', 'admin'), SubSlugControllers.deleteSubSlug);

export const SubSlugRoutes = router;