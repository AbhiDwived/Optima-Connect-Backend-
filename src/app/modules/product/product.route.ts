import express from 'express';
import authenticate from '../../middlewares/authenticate';
import { ProductController } from './product.controller';
import sellerAdminMiddleware from '../../middlewares/sellerAdminAuthorization';
import adminMiddleware from '../../middlewares/adminAuthorization';
import { validateProductOwnership } from '../../middlewares/ownershipValidation';
import { addSellerFilter } from '../../middlewares/sellerFilter';
import { StockAlertController } from '../stockAlert/stockAlert.controller';
import validateRequest from '../../middlewares/validateRequest';
import { ProductValidation } from './product.validation';

const router = express.Router();

/**
 * POST /api/v1/product
 * Creates a new product listing in the catalog.
 * Associates seller tenant metadata if invoked by a merchant; admin listings are treated as direct inventory.
 * Synchronizes new records into Elasticsearch asynchronously.
 * Restricted to authenticated users with 'admin' or 'seller' roles.
 */
router.post(
	'/',
	authenticate,
	sellerAdminMiddleware,
	validateRequest(ProductValidation.createProductValidationSchema),
	ProductController.createProduct,
);

/**
 * POST /api/v1/product/stock-alert
 * Public endpoint allowing shoppers to subscribe to restock notifications for out-of-stock items.
 */
router.post('/stock-alert', StockAlertController.createStockAlert);

/**
 * GET /api/v1/product/inventory-stats
 * Admin dashboard metric aggregating total SKU count, total units, out-of-stock count, and low-stock count.
 * Restricted to authenticated administrators.
 */
router.get('/inventory-stats', authenticate, adminMiddleware, ProductController.getInventoryStats);

/**
 * GET /api/v1/product/filter-options
 * Compiles distinct categories, brands, and price ranges across active inventory to populate admin search filters.
 * Restricted to authenticated administrators.
 */
router.get('/filter-options', authenticate, adminMiddleware, ProductController.getProductFilterOptions);

/**
 * GET /api/v1/product/admin/catalog-integrity-report
 * Performs deep audit identifying products with missing HSN codes, invalid image URLs, or zero price.
 * Restricted to authenticated administrators.
 */
router.get('/admin/catalog-integrity-report', authenticate, adminMiddleware, ProductController.getCatalogIntegrityReport);

/**
 * GET /api/v1/product
 * Public paginated catalog discovery endpoint with full-text search, category, brand, and pricing filters.
 */
router.get('/', ProductController.getAllProducts);

/**
 * GET /api/v1/product/sitemap-list
 * High-performance lightweight projection of all active product URLs for XML sitemap generation.
 */
router.get('/sitemap-list', ProductController.getProductsForSitemap);

/**
 * GET /api/v1/product/merchant-feed-list
 * Paginated data feed exporting products formatted for Google Merchant Center / Shopping feeds.
 */
router.get('/merchant-feed-list', ProductController.getProductsForMerchantFeed);

/**
 * GET /api/v1/product/affiliate-products
 * Lists external affiliate referral products, scoped to caller tenant if accessed by a seller.
 * Restricted to authenticated sellers and administrators.
 */
router.get('/affiliate-products', authenticate, sellerAdminMiddleware, addSellerFilter, ProductController.getAffiliateProducts);

/**
 * GET /api/v1/product/inactive-draft
 * Retrieves unpublished or draft products pending merchant review or inventory fulfillment.
 * Restricted to authenticated sellers and administrators.
 */
router.get('/inactive-draft', authenticate, sellerAdminMiddleware, addSellerFilter, ProductController.getInactiveAndDraftProducts);

/**
 * GET /api/v1/product/history/:id
 * Public endpoint retrieving product details (without incrementing page view counters).
 */
router.get('/history/:id', ProductController.getProductById);

/**
 * GET /api/v1/product/details/:id
 * Public endpoint retrieving full product details by MongoDB ObjectId, incrementing page views.
 */
router.get('/details/:id', ProductController.getProductById);

/**
 * GET /api/v1/product/search-suggestions?query=:searchTerm
 * Returns auto-complete typeahead suggestions across product names, categories, and brands.
 */
router.get("/search-suggestions", ProductController.getSearchSuggestions);

/**
 * GET /api/v1/product/low-stock/alert
 * Lists products currently at or below their configured reorder stock threshold.
 * Restricted to authenticated sellers and administrators.
 */
router.get('/low-stock/alert', authenticate, sellerAdminMiddleware, addSellerFilter, ProductController.getLowStockProducts);

/**
 * GET /api/v1/product/featured
 * Public showcase of curated featured products for landing pages and promotional sections.
 */
router.get('/featured', ProductController.getFeaturedProducts);

/**
 * GET /api/v1/product/new-arrivals
 * Public showcase of recently published catalog items sorted newest first.
 */
router.get('/new-arrivals', ProductController.getNewArrivals);

/**
 * GET /api/v1/product/sku/:sku
 * Direct public lookup resolving a product document by its unique SKU code.
 */
router.get('/sku/:sku', ProductController.getProductBySKU);

/**
 * GET /api/v1/product/brand/:brand
 * Public catalog listing filtering products by manufacturing brand name.
 */
router.get('/brand/:brand', ProductController.getProductsByBrand);

/**
 * GET /api/v1/product/url-slug/:urlSlug
 * Public canonical permalink resolver looking up product by clean SEO urlSlug.
 */
router.get('/url-slug/:urlSlug', ProductController.getProductsByUrlSlug);

/**
 * GET /api/v1/product/category/:category/facets
 * Computes available faceted navigation options (sub-categories, brands, price ranges) for a category.
 */
router.get('/category/:category/facets', ProductController.getCategoryFacets);
router.get('/listing-facets', ProductController.getListingFacets);

/**
 * GET /api/v1/product/category/:category
 * Public category catalog endpoint supporting cursor/page pagination and lightweight card projections.
 */
router.get('/menu/:mainSlug', ProductController.getMenuProducts);

router.get('/category/:category', ProductController.getProductsByCategory);

/**
 * GET /api/v1/product/category/:category/:slug
 * Resolves product detail page within a specific category hierarchy path.
 */
router.get('/category/:category/:slug', ProductController.getProductByCategorySlug);

/**
 * GET /api/v1/product/seller/:sellerEmail/category-summary
 * Aggregates product counts grouped by category for a specific seller storefront.
 */
router.get('/seller/:sellerEmail/category-summary', ProductController.getSellerCategorySummary);

/**
 * GET /api/v1/product/seller/:sellerEmail
 * Public seller storefront catalog listing products offered by a specific merchant.
 */
router.get('/seller/:sellerEmail', ProductController.getProductsBySellerEmail);

/**
 * GET /api/v1/product/:id/related
 * Returns sibling products sharing the same category for recommendation carousels.
 */
router.get('/:id/related', ProductController.getRelatedProducts);

/**
 * GET /api/v1/product/:id/frequently-bought-together
 * Returns complementary bundle product recommendations with combined bundle pricing.
 */
router.get('/:id/frequently-bought-together', ProductController.getFrequentlyBoughtTogether);

/**
 * GET /api/v1/product/:slug
 * Legacy or direct slug lookup for product landing pages.
 */
router.get('/:slug', ProductController.getProductBySlug);

/**
 * PUT /api/v1/product/:id
 * Full update of product attributes.
 * Enforces ownership validation so sellers can only modify their own catalog items.
 * Restricted to authenticated owners or administrators.
 */
router.put(
	'/:id',
	authenticate,
	validateProductOwnership,
	validateRequest(ProductValidation.updateProductValidationSchema),
	ProductController.updateProduct,
);

/**
 * PATCH /api/v1/product/status/:id
 * Toggles product publication lifecycle ('active', 'inactive', 'draft').
 * Restricted to authenticated product owners or administrators.
 */
router.patch('/status/:id', authenticate, sellerAdminMiddleware, validateProductOwnership, ProductController.updateProductStatus);

/**
 * PATCH /api/v1/product/soft-delete/:id
 * Soft-deletes a product by flagging `isDeleted: true` and recording caller role in `deletedBy`.
 * Restricted to authenticated product owners or administrators.
 */
router.patch('/soft-delete/:id', authenticate, sellerAdminMiddleware, validateProductOwnership, ProductController.softDeleteProduct);

/**
 * PATCH /api/v1/product/bulk-status
 * Batch updates publication status across an array of product IDs.
 * Restricted to authenticated administrators.
 */
router.patch('/bulk-status', authenticate, adminMiddleware, ProductController.bulkUpdateProductStatus);

/**
 * PATCH /api/v1/product/seller-status
 * Bulk suspends or activates all products owned by a specific merchant email.
 * Restricted to authenticated administrators.
 */
router.patch('/seller-status', authenticate, adminMiddleware, ProductController.bulkUpdateProductStatusBySeller);

/**
 * PATCH /api/v1/product/variant-stock/:productId/:variantIndex
 * Updates inventory level for a specific variant index within a product.
 * Restricted to authenticated product owners or administrators.
 */
router.patch('/variant-stock/:productId/:variantIndex', authenticate, sellerAdminMiddleware, validateProductOwnership, ProductController.updateVariantStock);

/**
 * PATCH /api/v1/product/wishlist/:id
 * Public atomic counter incrementing the wishlist bookmark count of a product.
 */
router.patch('/wishlist/:id', authenticate, ProductController.incrementWishlistCount);

/**
 * DELETE /api/v1/product/:id
 * Permanently removes a product from database and Elasticsearch cluster.
 * Restricted to authenticated product owners or administrators.
 */
router.delete('/:id', authenticate, validateProductOwnership, ProductController.deleteProduct);

export const ProductRoutes = router;
