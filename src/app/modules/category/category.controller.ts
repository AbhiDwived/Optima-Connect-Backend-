import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import AppError from '../../errors/AppError';
import { CategoryService } from './category.service';

// Handles creating a new category and binds the authenticated user ID (req.user._id) as creator
const createCategory = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user?._id;
	const category = await CategoryService.createCategory(req.body, userId);

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message: 'Category created successfully',
		data: category,
	});
});

// Retrieves all categories, with support for filtering to only categories with active products
const getAllCategories = catchAsync(async (req: Request, res: Response) => {
	const withProducts = req.query.withProducts === 'true';
	const categories = withProducts 
		? await CategoryService.getCategoriesWithProducts()
		: await CategoryService.getAllCategories();

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Categories retrieved successfully',
		data: categories,
	});
});

// Retrieves paginated list of categories having active products and attaches CDN caching headers
const getCategoriesWithProducts = catchAsync(async (req: Request, res: Response) => {
	const page = req.query.page ? Number(req.query.page) : undefined;
	const limit = req.query.limit ? Number(req.query.limit) : undefined;
	const result = await CategoryService.getCategoriesWithProducts(page, limit);
	res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Categories with products retrieved successfully',
		meta: result.meta,
		data: result.data,
	});
});

// Two-level category tree (main categories with their sub-categories) for menus
const getCategoryTree = catchAsync(async (_req: Request, res: Response) => {
	const tree = await CategoryService.getCategoryTree();
	res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Category tree retrieved successfully',
		data: tree,
	});
});

// Retrieves a single category by its unique URL slug with CDN caching headers
const getCategoryBySlug = catchAsync(async (req: Request, res: Response) => {
	const { slug } = req.params;
	const category = await CategoryService.getCategoryBySlug(slug);

	if (!category) {
		throw new AppError(httpStatus.NOT_FOUND, 'Category not found');
	}

	res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Category retrieved successfully',
		data: category,
	});
});

// Updates category details, ensuring non-admin callers can only edit categories they own
const updateCategory = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const userId = req.user?._id;
	const callerRole = req.user?.role;
	const updatedCategory = await CategoryService.updateCategory(id, req.body, userId, callerRole);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Category updated successfully',
		data: updatedCategory,
	});
});

// Retrieves a single category by its MongoDB ID
const getCategoryById = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const category = await CategoryService.getCategoryById(id);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Category retrieved successfully',
		data: category,
	});
});

// Retrieves all categories created by the currently logged-in seller (req.user._id)
const getMyCategoriesAsSeller = catchAsync(async (req: Request, res: Response) => {
	const sellerId = req.user?._id;
	const categories = await CategoryService.getCategoriesBySeller(sellerId!);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Seller categories retrieved successfully',
		data: categories,
	});
});

// Deletes a category by ID, ensuring non-admin callers can only delete categories they own
const deleteCategory = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const userId = req.user?._id;
	const callerRole = req.user?.role;
	const deletedCategory = await CategoryService.deleteCategory(id, userId, callerRole);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Category deleted successfully',
		data: deletedCategory,
	});
});

export const CategoryController = {
	createCategory,
	getAllCategories,
	getCategoriesWithProducts,
	getCategoryTree,
	getCategoryBySlug,
	getCategoryById,
	getMyCategoriesAsSeller,
	updateCategory,
	deleteCategory,
};
