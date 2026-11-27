import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import AppError from '../../errors/AppError';
import { BrandService } from './brand.service';

// Handles brand creation and binds the authenticated user ID (req.user._id) as creator
const createBrand = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user?._id;
	const brand = await BrandService.createBrand(req.body, userId);

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message: 'Brand created successfully',
		data: brand,
	});
});

// Retrieves all brands; sets CDN caching headers if compact format or products-only is requested
const getAllBrands = catchAsync(async (req: Request, res: Response) => {
	const compact = req.query.compact === 'true';
	const withProducts = req.query.withProducts === 'true';
	const brands = withProducts
		? await BrandService.getBrandsWithProducts()
		: await BrandService.getAllBrands(compact);

	if (compact || withProducts) {
		res.set('Cache-Control', 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400');
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Brands retrieved successfully',
		data: brands,
	});
});

// Retrieves paginated list of brands having active products and attaches CDN caching headers
const getBrandsWithProducts = catchAsync(async (req: Request, res: Response) => {
	const page = req.query.page ? Number(req.query.page) : undefined;
	const limit = req.query.limit ? Number(req.query.limit) : undefined;
	const result = await BrandService.getBrandsWithProducts(page, limit);
	res.set('Cache-Control', 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400');

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Brands with active products retrieved successfully',
		meta: result.meta,
		data: result.data,
	});
});

// Retrieves a single brand by its unique URL slug
const getBrandBySlug = catchAsync(async (req: Request, res: Response) => {
	const { slug } = req.params;
	const brand = await BrandService.getBrandBySlug(slug);

	if (!brand) {
		throw new AppError(httpStatus.NOT_FOUND, 'Brand not found');
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Brand retrieved successfully',
		data: brand,
	});
});

// Retrieves a single brand by its MongoDB ID
const getBrandById = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const brand = await BrandService.getBrandById(id);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Brand retrieved successfully',
		data: brand,
	});
});

// Retrieves all brands created by the currently logged-in seller (req.user._id)
const getMyBrandsAsSeller = catchAsync(async (req: Request, res: Response) => {
	const sellerId = req.user?._id;
	const brands = await BrandService.getBrandsBySeller(sellerId!);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Seller brands retrieved successfully',
		data: brands,
	});
});

// Updates brand details, verifying that non-admin callers can only edit brands they own
const updateBrand = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const userId = req.user?._id;
	const callerRole = req.user?.role;
	const updatedBrand = await BrandService.updateBrand(id, req.body, userId, callerRole);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Brand updated successfully',
		data: updatedBrand,
	});
});

// Deletes a brand by ID, verifying that non-admin callers can only delete brands they own
const deleteBrand = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const userId = req.user?._id;
	const callerRole = req.user?.role;
	const deletedBrand = await BrandService.deleteBrand(id, userId, callerRole);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Brand deleted successfully',
		data: deletedBrand,
	});
});

export const BrandController = {
	createBrand,
	getAllBrands,
	getBrandsWithProducts,
	getBrandBySlug,
	getBrandById,
	getMyBrandsAsSeller,
	updateBrand,
	deleteBrand,
};
