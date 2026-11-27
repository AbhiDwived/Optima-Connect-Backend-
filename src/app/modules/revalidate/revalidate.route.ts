import express from 'express';
import { RevalidateController } from './revalidate.controller';

const router = express.Router();

/**
 * Route: POST /api/v1/revalidate
 * Description: Triggers on-demand cache revalidation (Incremental Static Regeneration - ISR)
 *              for a specific frontend route path passed via query parameter (?path=/...).
 * Access / Role: System hook / Admin / Internal service call.
 * Business Intent: In a Jamstack or Next.js static site architecture, pages (such as product
 *                  details, category listings, and blog posts) are pre-rendered at build time
 *                  or cached at the CDN/edge. When updates occur in the database, this endpoint
 *                  is called to purge and regenerate the cached HTML/JSON for the given path
 *                  so that buyers immediately see updated stock, pricing, and descriptions
 *                  without waiting for background revalidation timers to expire.
 */
router.post('/', RevalidateController.revalidatePath);

export const RevalidateRoutes = router;