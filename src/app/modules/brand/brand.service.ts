import { TBrand } from './brand.interface';
import Brand from './brand.model';
import Product from '../product/product.model';
import { Types } from 'mongoose';
import AppError from '../../errors/AppError';
import httpStatus from 'http-status';
import { memoryCache } from '../../utils/memoryCache';

// Creates a new brand and binds the creator's userId to createdBy
const createBrand = async (brandData: TBrand, userId?: string) => {
	const brandWithUser = {
		...brandData,
		...(userId && { createdBy: new Types.ObjectId(userId) })
	};
	const brand = new Brand(brandWithUser);
	await brand.save();
	memoryCache.deleteByPrefix('brands:');
	return brand;
};

// Retrieves all brands sorted alphabetically; supports lightweight compact projection without population
const getAllBrands = async (compact = false) => {
	const query = Brand.find().sort({ name: 1 });
	if (compact) {
		return await query.select('_id name slug logo description status').lean();
	}
	return await query.populate('createdBy', 'name email role').lean();
};

// Aggregates active products per brand, filters out brands with zero products, and handles pagination
const getBrandsWithProducts = async (page?: number, limit?: number) => {
	const cacheKey = `brands:with-products:${page ?? 'all'}:${limit ?? 'all'}`;
	const cached = memoryCache.get<any>(cacheKey);
	if (cached) return cached;

	const brands = await Brand.find({ status: { $ne: 'inactive' } })
		.select('_id name slug logo description status updatedAt')
		.sort({ name: 1 })
		.lean();

	const counts = await Product.aggregate([
		{
			$match: {
				status: 'active',
				isDeleted: { $ne: true },
				$or: [{ price: { $gt: 0 } }, { isPriceOnRequest: true }],
			},
		},
		{ $group: { _id: { $toLower: { $trim: { input: '$brand' } } }, count: { $sum: 1 } } },
	]);

	const brandCountsMap = new Map<string, number>();
	counts.forEach((c) => {
		if (c._id) {
			brandCountsMap.set(c._id, c.count);
		}
	});

	const filteredBrands = brands
		.map((b) => {
			const nameKey = (b.name || '').trim().toLowerCase();
			const slugKey = (b.slug || '').trim().toLowerCase();
			const count = brandCountsMap.get(nameKey) || brandCountsMap.get(slugKey) || 0;
			return { ...b, productCount: count };
		})
		.filter((b) => b.productCount > 0);

	const total = filteredBrands.length;

	let result;
	if (page !== undefined && limit !== undefined) {
		const safePage = Math.max(1, page);
		const safeLimit = Math.max(1, limit);
		const totalPage = Math.max(1, Math.ceil(total / safeLimit));
		const startIndex = (safePage - 1) * safeLimit;
		const paginatedData = filteredBrands.slice(startIndex, startIndex + safeLimit);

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
			data: filteredBrands,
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

// Retrieves a single brand by its URL slug with populated creator details
const getBrandBySlug = async (slug: string) => {
	return await Brand.findOne({ slug }).populate('createdBy', 'name email role').lean();
};

// Retrieves a single brand by its MongoDB ID with populated creator details
const getBrandById = async (id: string) => {
	return await Brand.findById(id).populate('createdBy', 'name email role').lean();
};

// Retrieves all brands created by a specific seller ID, sorted by newest first
const getBrandsBySeller = async (sellerId: string) => {
	return await Brand.find({ createdBy: sellerId }).populate('createdBy', 'name email role').sort({ createdAt: -1 }).lean();
};

// Ensures caller is an admin or the original seller who created the brand before allowing edits or deletion
const assertCanModifyBrand = async (id: string, callerRole?: string, callerId?: string) => {
	const brand = await Brand.findById(id);
	if (!brand) {
		throw new AppError(httpStatus.NOT_FOUND, 'Brand not found');
	}

	if (callerRole === 'admin') {
		return brand;
	}

	const isOwner = !!callerId && !!brand.createdBy && brand.createdBy.toString() === callerId.toString();
	if (!isOwner) {
		throw new AppError(httpStatus.FORBIDDEN, 'You can only modify your own brands');
	}

	return brand;
};

// Updates brand details, regenerates URL slug if name changed, and records updatedBy user ID
const updateBrand = async (id: string, updateData: Partial<TBrand>, userId?: string, callerRole?: string) => {
	await assertCanModifyBrand(id, callerRole, userId);

	const updateWithUser = {
		...updateData,
		...(userId && { updatedBy: new Types.ObjectId(userId) })
	};

	if (updateData.name && !updateData.slug) {
		updateWithUser.slug = updateData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
	}

	memoryCache.deleteByPrefix('brands:');
	return await Brand.findByIdAndUpdate(id, updateWithUser, { new: true }).populate('createdBy updatedBy', 'name email role');
};

// Deletes a brand after verifying admin role or seller ownership
const deleteBrand = async (id: string, userId?: string, callerRole?: string) => {
	await assertCanModifyBrand(id, callerRole, userId);

	memoryCache.deleteByPrefix('brands:');
	return await Brand.findByIdAndDelete(id);
};

export const BrandService = {
	createBrand,
	getAllBrands,
	getBrandsWithProducts,
	getBrandBySlug,
	getBrandById,
	getBrandsBySeller,
	updateBrand,
	deleteBrand,
};
