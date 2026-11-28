import { TCategory } from './category.interface';
import Category from './category.model';
import Product from '../product/product.model';
import { Types } from 'mongoose';
import AppError from '../../errors/AppError';
import httpStatus from 'http-status';
import config from '../../config';
import { submitToIndexNow } from '../../utils/indexnow';
import logger from '../../utils/logger';
import { memoryCache } from '../../utils/memoryCache';

// Creates a new category, binds createdBy to the user ID, and notifies search engines via IndexNow
const createCategory = async (categoryData: TCategory, userId?: string) => {
	const categoryWithUser = {
		...categoryData,
		...(userId && { createdBy: new Types.ObjectId(userId) })
	};
	const category = new Category(categoryWithUser);
	await category.save();

	memoryCache.deleteByPrefix('categories:');
	memoryCache.deleteByPrefix('category:');

	const categoryUrl = `${config.domain_url || 'https://www.optimaconnect.in'}/category/${category.slug}`;
	submitToIndexNow([categoryUrl]).catch((err) => logger.error('IndexNow category creation submit failed:', err?.message));

	return category;
};

// Retrieves all categories sorted alphabetically with populated creator details
const getAllCategories = async () => {
	return await Category.find().populate('createdBy', 'name email role').sort({ name: 1 }).lean();
};

// Aggregates active products per category, filters out empty categories, and handles pagination
const getCategoriesWithProducts = async (page?: number, limit?: number) => {
	const cacheKey = `categories:with-products:${page ?? 'all'}:${limit ?? 'all'}`;
	const cached = memoryCache.get<any>(cacheKey);
	if (cached) return cached;

	const categories = await Category.find({ status: { $ne: 'inactive' } })
		.select('_id name slug image bannerImage description isFeatured status updatedAt isMainCategory parentCategory')
		.sort({ name: 1 })
		.lean();

	const counts = await Product.aggregate([
		{ 
			$match: { 
				status: 'active', 
				isDeleted: { $ne: true },
				$or: [{ price: { $gt: 0 } }, { isPriceOnRequest: true }],
			} 
		},
		{ $sort: { finalPrice: -1 } },
		{ $group: { _id: { $toLower: { $trim: { input: '$category' } } }, count: { $sum: 1 }, sampleImage: { $first: { $arrayElemAt: ['$productImages', 0] } } } },
	]);

	const categoryCountsMap = new Map<string, number>();
	const sampleImageMap = new Map<string, string>();
	counts.forEach((c) => {
		if (c._id) {
			categoryCountsMap.set(c._id, c.count);
			if (c.sampleImage) sampleImageMap.set(c._id, c.sampleImage);
		}
	});

	const filteredCategories = categories
		.map((c) => {
			const nameKey = (c.name || '').trim().toLowerCase();
			const slugKey = (c.slug || '').trim().toLowerCase();
			const count = categoryCountsMap.get(nameKey) || categoryCountsMap.get(slugKey) || 0;
			// Categories without their own picture use their highest-priced product's photo
			const fallback = sampleImageMap.get(nameKey) || sampleImageMap.get(slugKey);
			return { ...c, image: c.image || c.bannerImage || fallback, productCount: count };
		})
		.filter((c) => c.productCount > 0);

	const total = filteredCategories.length;

	let result;
	if (page !== undefined && limit !== undefined) {
		const safePage = Math.max(1, page);
		const safeLimit = Math.max(1, limit);
		const totalPage = Math.max(1, Math.ceil(total / safeLimit));
		const startIndex = (safePage - 1) * safeLimit;
		const paginatedData = filteredCategories.slice(startIndex, startIndex + safeLimit);

		result = {
			data: paginatedData,
			meta: {
				page: safePage,
				limit: safeLimit,
				total,
				totalPage,
			},
		};
	} else {
		result = {
			data: filteredCategories,
			meta: {
				page: 1,
				limit: total,
				total,
				totalPage: 1,
			},
		};
	}

	memoryCache.set(cacheKey, result, 300);
	return result;
};

// Retrieves a single category by its URL slug with populated creator details
/**
 * Two-level category tree for menus: main categories with their sub-categories
 * (only sub-categories that have live products). productCount on a main is the sum of its subs.
 */
const getCategoryTree = async () => {
	const cacheKey = 'categories:tree';
	const cached = memoryCache.get<any>(cacheKey);
	if (cached) return cached;

	const [mains, withProducts] = await Promise.all([
		Category.find({ isMainCategory: true, status: { $ne: 'inactive' } })
			.select('_id name slug image bannerImage description isFeatured')
			.sort({ name: 1 })
			.lean(),
		getCategoriesWithProducts(),
	]);
	const subs: any[] = Array.isArray(withProducts?.data) ? withProducts.data : [];

	const tree = mains
		.map((m: any) => {
			const children = subs
				.filter((c) => c.parentCategory && String(c.parentCategory) === String(m._id))
				.sort((a, b) => (b.productCount || 0) - (a.productCount || 0))
				.map((c) => ({ _id: c._id, name: c.name, slug: c.slug, image: c.image || c.bannerImage, productCount: c.productCount }));
			const productCount = children.reduce((sum, c) => sum + (c.productCount || 0), 0);
			return { ...m, image: m.image || m.bannerImage || children[0]?.image, productCount, children };
		})
		.filter((m) => m.children.length > 0);

	memoryCache.set(cacheKey, tree, 300);
	return tree;
};

const getCategoryBySlug = async (slug: string) => {
	const cacheKey = `category:slug:${slug.toLowerCase()}`;
	const cached = memoryCache.get<any>(cacheKey);
	if (cached) return cached;

	const result: any = await Category.findOne({ slug }).populate('createdBy', 'name email role').lean();
	if (result?.isMainCategory) {
		result.children = await Category.find({ parentCategory: result._id, status: { $ne: 'inactive' } })
			.select('_id name slug image bannerImage')
			.sort({ name: 1 })
			.lean();
	} else if (result?.parentCategory) {
		result.parent = await Category.findById(result.parentCategory).select('_id name slug').lean();
	}
	if (result) memoryCache.set(cacheKey, result, 600);
	return result;
};

// Ensures caller is an admin or the original seller who created the category before allowing edits or deletion
const assertCanModifyCategory = async (id: string, callerRole?: string, callerId?: string) => {
	const category = await Category.findById(id);
	if (!category) {
		throw new AppError(httpStatus.NOT_FOUND, 'Category not found');
	}

	if (callerRole === 'admin') {
		return category;
	}

	const isOwner = !!callerId && !!category.createdBy && category.createdBy.toString() === callerId.toString();
	if (!isOwner) {
		throw new AppError(httpStatus.FORBIDDEN, 'You can only modify your own categories');
	}

	return category;
};

// Updates category details, regenerates URL slug if name changed, sets updatedBy, and notifies IndexNow
const updateCategory = async (id: string, updateData: Partial<TCategory>, userId?: string, callerRole?: string) => {
	await assertCanModifyCategory(id, callerRole, userId);

	const updateWithUser = {
		...updateData,
		...(userId && { updatedBy: new Types.ObjectId(userId) })
	};

	if (updateData.name && !updateData.slug) {
		updateWithUser.slug = updateData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
	}

	const updatedCategory = await Category.findByIdAndUpdate(id, updateWithUser, { new: true }).populate('createdBy updatedBy', 'name email role');

	if (updatedCategory) {
		memoryCache.deleteByPrefix('categories:');
		memoryCache.deleteByPrefix('category:');
		const categoryUrl = `${config.domain_url || 'https://www.optimaconnect.in'}/category/${updatedCategory.slug}`;
		submitToIndexNow([categoryUrl]).catch((err) => logger.error('IndexNow category update submit failed:', err?.message));
	}

	return updatedCategory;
};

// Deletes a category after verifying admin role or seller ownership
const deleteCategory = async (id: string, userId?: string, callerRole?: string) => {
	await assertCanModifyCategory(id, callerRole, userId);

	memoryCache.deleteByPrefix('categories:');
	memoryCache.deleteByPrefix('category:');
	return await Category.findByIdAndDelete(id);
};

// Retrieves a single category by its MongoDB ID with populated creator details
const getCategoryById = async (id: string) => {
	return await Category.findById(id).populate('createdBy', 'name email role').lean();
};

// Retrieves all categories created by a specific seller ID, sorted by newest first
const getCategoriesBySeller = async (sellerId: string) => {
	return await Category.find({ createdBy: sellerId }).populate('createdBy', 'name email role').sort({ createdAt: -1 }).lean();
};

export const CategoryService = {
	createCategory,
	getAllCategories,
	getCategoriesWithProducts,
	getCategoryTree,
	getCategoryBySlug,
	getCategoryById,
	getCategoriesBySeller,
	updateCategory,
	deleteCategory,
};
