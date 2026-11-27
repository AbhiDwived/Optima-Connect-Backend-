import express from 'express';
import { BrandController } from './brand.controller';
import authenticate from '../../middlewares/authenticate';
import sellerAdminMiddleware from '../../middlewares/sellerAdminAuthorization';
import validateRequest from '../../middlewares/validateRequest';
import { BrandValidation } from './brand.validation';

const router = express.Router();

// Creates a new brand profile. Requires authentication with seller or admin role.
router.post('/', 
	authenticate, 
	sellerAdminMiddleware, 
	validateRequest(BrandValidation.createBrandValidationSchema),
	BrandController.createBrand
);

// Retrieves all brands. Public route.
router.get('/', BrandController.getAllBrands);

// Retrieves all brands that have active products assigned to them with caching. Public route.
router.get('/with-products', BrandController.getBrandsWithProducts);

// Retrieves brands created by the currently authenticated seller. Seller or admin only.
router.get('/my-brands', authenticate, sellerAdminMiddleware, BrandController.getMyBrandsAsSeller);

// Retrieves a single brand by its MongoDB ID. Public route.
router.get('/id/:id', BrandController.getBrandById);

// Retrieves a single brand by its URL slug. Public route.
router.get('/:slug', BrandController.getBrandBySlug);

// Updates an existing brand. Restricted to brand creator (seller) or admin.
router.put('/:id', 
	authenticate, 
	sellerAdminMiddleware, 
	validateRequest(BrandValidation.updateBrandValidationSchema),
	BrandController.updateBrand
);

// Deletes a brand by ID. Restricted to brand creator (seller) or admin.
router.delete('/:id', authenticate, sellerAdminMiddleware, BrandController.deleteBrand);

export const BrandRoutes = router;