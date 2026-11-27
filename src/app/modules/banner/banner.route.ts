import express from 'express';
import { BannerController } from './banner.controller';
import { auth } from '../../middlewares/auth';
import { USER_ROLE } from '../user/user.constants';

const router = express.Router();

// Creates a new banner. Admin only.
router.post('/',
  auth(USER_ROLE.admin),
  BannerController.createBanner
);

// Retrieves all banners, with optional filter by banner type in query. Public / admin.
router.get('/', BannerController.getAllBanners);

// Retrieves all currently active banners for storefront display with CDN cache headers. Public route.
router.get('/active', BannerController.getActiveBanners);

// Retrieves a single banner by MongoDB ID or slug/title. Public route.
router.get('/:idOrSlug', BannerController.getBannerByIdOrSlug);

// Updates an existing banner's details and settings by ID. Admin only.
router.put('/:id',
  auth(USER_ROLE.admin),
  BannerController.updateBanner
);

// Toggles the active/inactive status of a banner by ID. Admin only.
router.patch('/:id/toggle', auth(USER_ROLE.admin), BannerController.toggleBannerStatus);

// Permanently deletes a banner by ID. Admin only.
router.delete('/:id', auth(USER_ROLE.admin), BannerController.deleteBanner);

export const BannerRoutes = router;