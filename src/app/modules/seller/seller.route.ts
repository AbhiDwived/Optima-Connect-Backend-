
import express from 'express';
import { SellerController } from './seller.controller';
import authenticate from '../../middlewares/authenticate';
import sellerAdminMiddleware from '../../middlewares/sellerAdminAuthorization';
import adminMiddleware from '../../middlewares/adminAuthorization';

const router = express.Router();

/**
 * Route: POST /api/v1/seller/create-profile
 * Description: Registers a new vendor storefront profile for an authenticated user whose
 *              role has been upgraded to 'seller'.
 * Access / Role: Authenticated Seller or Admin.
 * Middleware: authenticate, sellerAdminMiddleware
 */
router.post('/create-profile', authenticate, sellerAdminMiddleware, SellerController.createSellerProfile);

/**
 * Route: PUT /api/v1/seller/update-profile/:email
 * Description: Updates storefront brand details, contact info, physical address, and social links.
 * Access / Role: Authenticated Seller (matching own email) or Admin.
 * Middleware: authenticate, sellerAdminMiddleware
 */
router.put('/update-profile/:email', authenticate, sellerAdminMiddleware, SellerController.updateSellerProfile);

/**
 * Route: GET /api/v1/seller/profile/:email
 * Description: Retrieves public storefront profile data by seller account email.
 *              Supports `?compact=true` for lightweight rendering with edge caching headers.
 * Access / Role: Public / Unauthenticated.
 */
router.get('/store-profile', SellerController.getStoreProfile);

router.get('/profile/:email', SellerController.getSellerByEmail);

/**
 * Route: GET /api/v1/seller/by-email/:email
 * Description: Alternate alias endpoint for retrieving seller profile by email.
 * Access / Role: Public / Unauthenticated.
 */
router.get('/by-email/:email', SellerController.getSellerByEmail);

/**
 * Route: GET /api/v1/seller/rating/:email
 * Description: Computes live aggregated star ratings and total review counts across all products
 *              listed by the specified seller email.
 * Access / Role: Public / Unauthenticated.
 */
router.get('/rating/:email', SellerController.getSellerRating);

/**
 * Route: GET /api/v1/seller/media/:id/:kind
 * Description: Streams or redirects seller brand media (logo or banner).
 *              Serves decoded base64 images with 1-year immutable cache headers,
 *              or issues a 302 redirect to authorized S3 media URLs.
 * Access / Role: Public / Unauthenticated.
 */
router.get('/media/:id/:kind', SellerController.getSellerMedia);

/**
 * Route: GET /api/v1/seller/with-products
 * Description: Convenience endpoint retrieving all sellers who have at least one active catalog product,
 *              bypassing pagination for directory listings.
 * Access / Role: Public / Unauthenticated.
 */
router.get('/with-products', (req, res) => {
	req.query.withProducts = 'true';
	req.query.pagination = 'false';
	SellerController.getAllSellers(req, res);
});

/**
 * Route: GET /api/v1/seller/slug/:slug
 * Description: Retrieves seller storefront details by unique URL vanity slug.
 *              Powers public merchant storefront pages (e.g. `/seller/tata-steel`).
 * Access / Role: Public / Unauthenticated.
 */
router.get('/slug/:slug', SellerController.getSellerBySlug);

/**
 * Route: PATCH /api/v1/seller/extend-validity/:email
 * Description: Extends or sets an explicit validity expiration date for a seller's account.
 * Access / Role: Authenticated Admin only.
 * Middleware: authenticate, adminMiddleware
 */
router.patch('/extend-validity/:email', authenticate, adminMiddleware, SellerController.extendSellerValidity);

/**
 * Route: PATCH /api/v1/seller/update-commission/:email
 * Description: Adjusts marketplace sales commission percentage for a seller on the commission model.
 *              Appends an entry to `commissionHistory` and sends an automated alert to the seller.
 * Access / Role: Authenticated Admin only.
 * Middleware: authenticate, adminMiddleware
 */
router.patch('/update-commission/:email', authenticate, adminMiddleware, SellerController.updateCommissionRate);

/**
 * Route: PATCH /api/v1/seller/verify/:email
 * Description: Manually sets or revokes the verified business badge (`brand.verified`) on a seller.
 * Access / Role: Authenticated Admin only.
 * Middleware: authenticate, adminMiddleware
 */
router.patch('/verify/:email', authenticate, adminMiddleware, SellerController.verifySeller);

/**
 * Route: PATCH /api/v1/seller/toggle-block/:email
 * Description: Toggles administrative block on a seller account.
 *              Cascades status across linked user records and automatically deactivates/reactivates
 *              all products listed by this seller to protect buyers.
 * Access / Role: Authenticated Admin only.
 * Middleware: authenticate, adminMiddleware
 */
router.patch('/toggle-block/:email', authenticate, adminMiddleware, SellerController.toggleBlockSeller);

/**
 * Route: POST /api/v1/seller/sync-verification
 * Description: Batch syncs verification status for all sellers whose onboarding requests were approved.
 * Access / Role: Authenticated Admin only.
 * Middleware: authenticate, adminMiddleware
 */
router.post('/sync-verification', authenticate, adminMiddleware, SellerController.syncVerificationStatus);

/**
 * Route: GET /api/v1/seller/all-sellers
 * Description: Retrieves paginated list of all marketplace sellers with live product counts
 *              and follower counts aggregated in real time.
 * Access / Role: Public / Unauthenticated.
 */
router.get('/all-sellers', SellerController.getAllSellers);

/**
 * Route: GET /api/v1/seller/pickup-location
 * Description: Checks whether the calling seller has registered an active warehouse pickup
 *              location with Shiprocket logistics.
 * Access / Role: Authenticated Seller or Admin.
 * Middleware: authenticate, sellerAdminMiddleware
 */
router.get('/pickup-location', authenticate, sellerAdminMiddleware, SellerController.getPickupLocationStatus);

/**
 * Route: POST /api/v1/seller/pickup-location/sync
 * Description: Registers or synchronizes the seller's physical warehouse address with the
 *              Shiprocket logistics API to obtain a pickup location nickname.
 * Access / Role: Authenticated Seller or Admin.
 * Middleware: authenticate, sellerAdminMiddleware
 */
router.post('/pickup-location/sync', authenticate, sellerAdminMiddleware, SellerController.syncPickupLocation);

export const SellerRoutes = router;

