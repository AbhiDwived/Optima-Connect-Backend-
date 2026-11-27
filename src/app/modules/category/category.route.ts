import express from 'express';
import { CategoryController } from './category.controller';
import authenticate from '../../middlewares/authenticate';
import sellerAdminMiddleware from '../../middlewares/sellerAdminAuthorization';
import validateRequest from '../../middlewares/validateRequest';
import { CategoryValidation } from './category.validation';

const router = express.Router();

// Creates a new product category. Requires authentication with seller or admin role.
router.post('/', 
	authenticate, 
	sellerAdminMiddleware, 
	validateRequest(CategoryValidation.createCategoryValidationSchema),
	CategoryController.createCategory
);

// Retrieves all categories. Public route.
router.get('/', CategoryController.getAllCategories);

// Retrieves categories having active products with CDN caching headers. Public route.
router.get('/with-products', CategoryController.getCategoriesWithProducts);

router.get('/tree', CategoryController.getCategoryTree);

// Retrieves categories created by the currently authenticated seller. Seller or admin only.
router.get('/my-categories', authenticate, sellerAdminMiddleware, CategoryController.getMyCategoriesAsSeller);

// Retrieves a single category by its MongoDB ID. Public route.
router.get('/id/:id', CategoryController.getCategoryById);

// Retrieves a single category by its URL slug. Public route.
router.get('/:slug', CategoryController.getCategoryBySlug);

// Updates an existing category. Restricted to category creator (seller) or admin.
router.put('/:id', 
	authenticate, 
	sellerAdminMiddleware, 
	validateRequest(CategoryValidation.updateCategoryValidationSchema),
	CategoryController.updateCategory
);

// Deletes a category by ID. Restricted to category creator (seller) or admin.
router.delete('/:id', authenticate, sellerAdminMiddleware, CategoryController.deleteCategory);

export const CategoryRoutes = router;
