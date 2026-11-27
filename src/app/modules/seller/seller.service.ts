import { Types } from 'mongoose';
import Product from '../product/product.model';
import Review from '../review/review.model';
import { User } from '../user/user.model';
import { TSellerProfile } from './seller.interface';
import { Seller } from './seller.model';
import { normalizePhoneE164 } from '../../utils/phone';
import { Follow } from '../follow/follow.model';
import config from '../../config';
import AppError from '../../errors/AppError';
import { isManagedSellerMediaUrl } from '../../utils/sellerMedia';
import { memoryCache } from '../../utils/memoryCache';

/**
 * validateSellerMedia: Security validator for seller branding assets.
 * Ensures that logo and banner image URLs originate exclusively from authorized
 * AWS S3 buckets or designated internal media endpoints, preventing untrusted external
 * image hotlinking, arbitrary media redirection, or SSRF risks.
 */
const validateSellerMedia = (data: Partial<TSellerProfile>): void => {
	for (const field of ['logo', 'banner'] as const) {
		const value = data.brand?.[field];
		if (value !== undefined && !isManagedSellerMediaUrl(value, config.aws.s3_bucket, config.aws.region)) {
			throw new AppError(400, `Seller ${field} must be uploaded through the image upload endpoint`);
		}
	}
};

export const SellerService = {

	/**
	 * Service: createProfile
	 * Description: Registers a brand-new seller profile for an approved vendor user.
	 * Business Logic:
	 *  1. Validates media URLs to ensure they reside in managed cloud storage.
	 *  2. Verifies that the user account exists and possesses the 'seller' role.
	 *  3. Enforces single-profile constraint: an email cannot create multiple vendor storefronts.
	 *  4. Enforces brand slug uniqueness across the entire marketplace.
	 *  5. Checks onboarding requests: if the vendor had a pre-approved `SellerRequest`,
	 *     automatically sets `brand.verified: true`.
	 *  6. Grants a 7-day initial membership trial (`validTill = now + 7 days`).
	 *  7. Formats phone and WhatsApp numbers into international E.164 standards.
	 */
	createProfile: async (userId: string, data: TSellerProfile) => {
		validateSellerMedia(data);

		const user = await User.findById(userId);
		if (!user) throw new Error('User not found');

		if (user.role !== 'seller') {
			throw new Error('User is not approved as a seller yet');
		}

		const existingProfile = await Seller.findOne({ userEmail: user.email });
		if (existingProfile) {
			throw new Error('Seller profile already exists for this user');
		}

		const slugExists = await Seller.findOne({ 'brand.slug': data.brand.slug });
		if (slugExists) {
			throw new Error('Brand slug already exists. Choose a different one.');
		}

		const { SellerRequest } = await import('../sellerRequest/sellerRequest.model');
		const approvedRequest = await SellerRequest.findOne({
			email: user.email,
			status: 'approved'
		});

		const validTill = new Date();
		validTill.setDate(validTill.getDate() + 7);

		const profile = await Seller.create({
			...data,
			userEmail: user.email,
			validTill,
			brand: {
				...data.brand,
				phone: normalizePhoneE164(data.brand.phone),
				whatsapp: normalizePhoneE164(data.brand.whatsapp),
				verified: !!approvedRequest 
			}
		});

		memoryCache.invalidatePrefix('seller:');
		return profile;
	},

	/**
	 * Service: getSellerByEmail
	 * Description: Retrieves seller storefront details by account email.
	 * Logic:
	 *  - Performs case-insensitive, regex-escaped email match.
	 *  - When `compact=true`, projects only essential display fields for high-speed response.
	 */
	getSellerByEmail: async (email: string, compact = false) => {
		const decodedEmail = decodeURIComponent(email || '').trim();
		const escapedEmail = decodedEmail.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
		const emailRegex = new RegExp(`^${escapedEmail}$`, 'i');

		if (compact) {
			return Seller.findOne({ userEmail: emailRegex })
				.select('_id userEmail brand.name brand.slug brand.logo brand.tagline brand.description brand.verified brand.location brand.phone brand.whatsapp')
				.lean();
		}
		const seller = await Seller.findOne({ userEmail: emailRegex });
		return seller;
	},

	/**
	 * Service: extendSellerValidity
	 * Description: Adds or subtracts days from a seller's active membership expiration date.
	 * Logic:
	 *  - If current `validTill` is in the future, extends from that future date.
	 *  - If already expired, extends relative to `now`.
	 */
	extendSellerValidity: async (email: string, extraDays: number) => {
		const decodedEmail = decodeURIComponent(email || '').trim();
		const escapedEmail = decodedEmail.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
		const emailRegex = new RegExp(`^${escapedEmail}$`, 'i');

		const seller = await Seller.findOne({ userEmail: emailRegex });
		if (!seller) throw new Error("Seller not found");

		const now = new Date();

		const currentValidTill =
			seller.validTill && new Date(seller.validTill) > now
				? new Date(seller.validTill)
				: now;

		currentValidTill.setDate(currentValidTill.getDate() + extraDays);

		await Seller.updateOne(
			{ userEmail: emailRegex },
			{ $set: { validTill: currentValidTill } }
		);

		const updatedSeller = await Seller.findOne({ userEmail: emailRegex });
		return updatedSeller;
	},

	/**
	 * Service: getAllSellers
	 * Description: Retrieves a paginated list of marketplace sellers combined with live
	 *              active product counts and follower counts computed via MongoDB aggregation pipelines.
	 * Aggregation Details:
	 *  1. Fetches matching sellers using pagination or returns all if `pagination=false`.
	 *  2. Concurrently runs two aggregations:
	 *     - Groups active, non-deleted products by `sellerEmail` to count inventory offerings.
	 *     - Groups follow records by `seller` ObjectId to tally store followers.
	 *  3. Merges productCount and followerCount into each seller profile.
	 *  4. If `withProducts=true`, filters out inactive vendors with 0 items.
	 */
	getAllSellers: async (query: Record<string, unknown> = {}) => {
		const cacheKey = `seller:all:${JSON.stringify(query)}`;
		const cached = memoryCache.get<any[]>(cacheKey);
		if (cached) return cached;

		const page = Number(query.page) || 1;
		const limit = Number(query.limit) || 100;
		const skip = (page - 1) * limit;

		const compactFields = '_id userEmail brand.name brand.slug brand.logo brand.banner brand.tagline brand.description brand.verified brand.joinedAt brand.address.city brand.address.state';
		const sellerQuery =
			query.pagination === 'false'
				? Seller.find({})
				: Seller.find({}).skip(skip).limit(limit);
		const sellers = await (query.compact === 'true' ? sellerQuery.select(compactFields) : sellerQuery).lean();

		const emails = sellers.map((s) => s.userEmail).filter(Boolean);
		const sellerIds = sellers.map((s) => s._id);
		const [counts, followerCounts] = await Promise.all([
			Product.aggregate([
				{ $match: { sellerEmail: { $in: emails }, status: 'active', isDeleted: { $ne: true } } },
				{ $group: { _id: '$sellerEmail', count: { $sum: 1 } } },
			]),
			Follow.aggregate([
				{ $match: { seller: { $in: sellerIds } } },
				{ $group: { _id: '$seller', count: { $sum: 1 } } },
			]),
		]);
		const countByEmail = new Map(counts.map((c: { _id: string; count: number }) => [c._id, c.count]));
		const followersBySeller = new Map(followerCounts.map((c: { _id: unknown; count: number }) => [String(c._id), c.count]));

		const result = sellers.map((s) => ({
			...s,
			productCount: countByEmail.get(s.userEmail) || 0,
			followerCount: followersBySeller.get(String(s._id)) || 0,
		}));

		const finalResult = (query.withProducts === 'true' || query.with_products === 'true')
			? result.filter((s) => s.productCount > 0)
			: result;

		memoryCache.set(cacheKey, finalResult, 300);
		return finalResult;
	},

	/**
	 * Service: updateProfile
	 * Description: Modifies an existing seller's profile details.
	 * Security & Validation:
	 *  - Validates media asset origins.
	 *  - If brand slug is modified, checks that the new slug is not already taken by another merchant.
	 *  - Normalizes updated phone and WhatsApp numbers into E.164.
	 *  - Preserves existing verified badge status to prevent unauthorized self-verification.
	 */
	updateProfile: async (email: string, data: Partial<TSellerProfile>) => {
		validateSellerMedia(data);
		const decodedEmail = decodeURIComponent(email || '').trim();
		const escapedEmail = decodedEmail.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
		const emailRegex = new RegExp(`^${escapedEmail}$`, 'i');

		const seller = await Seller.findOne({ userEmail: emailRegex });
		if (!seller) throw new Error('Seller profile not found');

		if (data.brand?.slug && data.brand.slug !== seller.brand.slug) {
			const slugExists = await Seller.findOne({ 'brand.slug': data.brand.slug });
			if (slugExists) {
				throw new Error('Brand slug already exists. Choose a different one.');
			}
		}

		if (data.brand?.phone) data.brand.phone = normalizePhoneE164(data.brand.phone);
		if (data.brand?.whatsapp) data.brand.whatsapp = normalizePhoneE164(data.brand.whatsapp);

		if (data.brand && data.brand.verified === undefined && seller.brand?.verified !== undefined) {
			data.brand.verified = seller.brand.verified;
		}

		const updatedSeller = await Seller.findOneAndUpdate(
			{ userEmail: emailRegex },
			{ $set: data },
			{ new: true, runValidators: true }
		);

		memoryCache.invalidatePrefix('seller:');
		return updatedSeller;
	},

	/**
	 * Service: updateCommissionRate
	 * Description: Updates the commission percentage for a merchant operating on the commission model.
	 * Business Logic:
	 *  - Verifies seller operates under the `commission` model.
	 *  - Appends a new immutable entry to `commissionHistory` recording rate, effective date, author, and reason.
	 *  - Sets the new active `commissionPercentage` on the profile.
	 */
	updateCommissionRate: async (
		email: string,
		newPercentage: number,
		effectiveDate: Date,
		changedBy: string,
		reason?: string
	) => {
		const seller = await Seller.findOne({ userEmail: email });
		if (!seller) throw new Error('Seller profile not found');

		if (seller.sellerModel !== 'commission') {
			throw new Error('Seller is not on commission model');
		}

		const commissionHistory = seller.commissionHistory || [];

		commissionHistory.push({
			percentage: newPercentage,
			effectiveDate,
			changedBy,
			reason: reason || 'Rate updated by admin'
		});

		const updatedSeller = await Seller.findOneAndUpdate(
			{ userEmail: email },
			{
				$set: {
					commissionPercentage: newPercentage,
					commissionHistory: commissionHistory
				}
			},
			{ new: true, runValidators: true }
		);

		return updatedSeller;
	},

	/**
	 * Service: getEffectiveCommissionRate
	 * Description: Resolves the exact commission percentage rate that was legally effective on a specific order date.
	 * Business Intent:
	 *  - In marketplace accounting, rate changes cannot retroactively alter commissions for past orders.
	 *  - This method sorts `commissionHistory` in descending order by `effectiveDate` and selects
	 *    the newest rate where `effectiveDate <= orderDate`.
	 *  - Falls back to current `commissionPercentage` or 0 if no historical match exists.
	 */
	getEffectiveCommissionRate: (seller: Pick<TSellerProfile, 'commissionPercentage' | 'commissionHistory'>, orderDate: Date) => {
		if (!seller.commissionHistory || seller.commissionHistory.length === 0) {
			return seller.commissionPercentage || 0;
		}

		const sortedHistory = [...seller.commissionHistory].sort(
			(a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime()
		);

		for (const entry of sortedHistory) {
			if (new Date(entry.effectiveDate) <= orderDate) {
				return entry.percentage;
			}
		}

		return seller.commissionPercentage || 0;
	},

	/**
	 * Service: syncVerificationWithRequests
	 * Description: Batch syncs verification status across all seller profiles whose onboarding requests are approved.
	 * Returns: Count of updated records.
	 */
	syncVerificationWithRequests: async () => {
		const { SellerRequest } = await import('../sellerRequest/sellerRequest.model');

		const approvedRequests = await SellerRequest.find({ status: 'approved' });

		for (const request of approvedRequests) {
			await Seller.updateOne(
				{ userEmail: request.email },
				{ $set: { 'brand.verified': true } }
			);
		}

		return { updated: approvedRequests.length };
	},

	/**
	 * Service: getSellerRating
	 * Description: Aggregates real-time ratings and total customer review counts across all
	 *              products cataloged under this seller's account email.
	 * Pipeline:
	 *  1. Finds all product IDs matching `sellerEmail`.
	 *  2. Unwinds and matches reviews whose `productId` is in that list.
	 *  3. Groups by null to sum ratings and count reviews.
	 *  4. Computes average rating rounded to 1 decimal place.
	 */
	getSellerRating: async (identifier: string) => {
		let sellerEmail = identifier;
		if (Types.ObjectId.isValid(identifier)) {
			const seller = await Seller.findById(identifier).select('userEmail').lean();
			if (seller?.userEmail) {
				sellerEmail = seller.userEmail;
			}
		} else if (!identifier.includes('@')) {
			const seller = await Seller.findOne({ 'brand.slug': identifier }).select('userEmail').lean();
			if (seller?.userEmail) {
				sellerEmail = seller.userEmail;
			}
		}

		const productIds = await Product.find(
			{ sellerEmail: sellerEmail },
			{ _id: 1 }
		).lean();

		if (!productIds.length) {
			return { averageRating: 0, totalReviews: 0 };
		}

		const ids = productIds.map(p => p._id);

		const ratingStats = await Review.aggregate([
			{ $match: { productId: { $in: ids } } },
			{
				$group: {
					_id: null,
					totalRating: { $sum: "$rating" },
					totalReviews: { $sum: 1 },
				},
			},
		]);

		if (!ratingStats.length) {
			return { averageRating: 0, totalReviews: 0 };
		}

		const { totalRating, totalReviews } = ratingStats[0];

		return {
			averageRating: Number((totalRating / totalReviews).toFixed(1)),
			totalReviews,
		};
	},

	/**
	 * Service: getSellerBySlug
	 * Description: Retrieves seller storefront details by unique URL vanity slug.
	 * Parameters:
	 *  - `slug`: Storefront slug.
	 *  - `compact`: (optional) When true, projects a minimal field set for lightweight rendering.
	 */
	getSellerBySlug: async (slug: string, compact: boolean = false) => {
		const query = Seller.findOne({ 'brand.slug': slug });
		if (compact) {
			query.select('_id userEmail updatedAt brand.name brand.slug brand.tagline brand.description brand.logo brand.banner brand.verified brand.joinedAt brand.phone brand.address brand.gstin brand.location brand.socialLinks');
		}
		return await query.lean();
	},

	/**
	 * Service: getSellerMedia
	 * Description: Queries raw logo or banner field for the specified seller ID.
	 * Used by `getSellerMedia` controller to stream base64 data or resolve S3 URLs.
	 */
	getSellerMedia: async (id: string, kind: 'logo' | 'banner') => {
		const seller = await Seller.findById(id).select(`brand.${kind}`).lean();
		return seller?.brand?.[kind] || null;
	},
};

