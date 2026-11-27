
import { Request, Response } from 'express';
import { getStoreSeller } from './seller.store';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import AppError from '../../errors/AppError';
import { SellerService } from './seller.service';
import { Seller } from './seller.model';
import logger from '../../utils/logger';
import config from '../../config';
import { isManagedSellerMediaUrl } from '../../utils/sellerMedia';
import { AuditService } from '../audit/audit.service';
import { extractToken, verifyAccessToken, findUserByEmail } from '../../middlewares/authCore';

// Soft auth: identify the caller from an optional token without rejecting anonymous requests.
const resolveOptionalSellerUser = async (req: Request): Promise<{ email?: string; role?: string } | null> => {
	try {
		const token = extractToken(req);
		if (!token) return null;
		const decoded = verifyAccessToken(token);
		const user = await findUserByEmail(decoded.email, { excludePassword: true });
		return user ? { email: user.email, role: user.role } : null;
	} catch {
		return null;
	}
};

// Remove business/tax fields that must not be exposed to the public or to other sellers.
// The owning seller and admins still receive the full object.
const stripSensitiveSellerFields = <T extends Record<string, unknown>>(seller: T | null): T | null => {
	if (!seller || typeof seller !== 'object') return seller;
	// Mongoose documents must be converted to a plain object first, otherwise spreading
	// exposes internals ($__/_doc) and the nested delete misses the real `_doc.brand`.
	const maybeDoc = seller as { toObject?: () => Record<string, unknown> };
	const clone: Record<string, unknown> = typeof maybeDoc.toObject === 'function' ? maybeDoc.toObject() : { ...seller };
	delete clone.commissionPercentage;
	delete clone.commissionHistory;
	const brand = clone.brand;
	if (brand && typeof brand === 'object') {
		const brandClone = { ...(brand as Record<string, unknown>) };
		delete brandClone.pan;
		delete brandClone.cin;
		delete brandClone.gstin;
		clone.brand = brandClone;
	}
	return clone as T;
};

const isValidGSTIN = (gstin: string): boolean => {
	return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin.trim().toUpperCase());
};

const isValidPAN = (pan: string): boolean => {
	return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan.trim().toUpperCase());
};

/** Loosely-typed seller storefront payload whose branding media URLs are rewritten before responding. */
type StorefrontSeller = {
	_id?: unknown;
	brand?: { logo?: string; banner?: string; [key: string]: unknown };
	[key: string]: unknown;
};

/**
 * Controller: SellerController.createSellerProfile
 * Description: Creates a new vendor storefront profile for an onboarded seller user.
 * User Context:
 *  - `req.user._id`: ID of the authenticated user whose account was upgraded to 'seller'.
 * Body: Brand identity, physical warehouse address, phone/WhatsApp, GSTIN/PAN, and media.
 * Response: 201 Created with the saved seller profile document.
 */
export const createSellerProfile = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user._id;
	const data = req.body;

	// Non-admin sellers cannot self-assign verification, validity, or bypass commissions
	if (req.user?.role !== 'admin') {
		if (data.brand) {
			delete data.brand.verified;
		}
		delete data.commissionPercentage;
		delete data.validTill;
		delete data.isBlocked;
		delete data.status;
	}

	if (data.brand?.gstin && !isValidGSTIN(data.brand.gstin)) {
		throw new AppError(httpStatus.BAD_REQUEST, 'Invalid GSTIN format. Must be a valid 15-character Indian GSTIN');
	}
	if (data.brand?.pan && !isValidPAN(data.brand.pan)) {
		throw new AppError(httpStatus.BAD_REQUEST, 'Invalid PAN format. Must be a valid 10-character PAN');
	}

	const result = await SellerService.createProfile(userId, data);

	AuditService.log({
		userId: req.user?._id?.toString(),
		userEmail: req.user?.email,
		role: req.user?.role,
		action: 'SELLER_PROFILE_CREATED',
		resource: 'Seller',
		resourceId: result?._id?.toString(),
		ipAddress: req.ip,
	});

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message: '✅ Seller profile created successfully',
		data: result,
	});
});

/**
 * Controller: SellerController.getSellerByEmail
 * Description: Retrieves public storefront profile data by seller account email.
 * Query Parameters:
 *  - `compact`: 'true' | 'false'. When true, projects lightweight fields and sets CDN edge cache headers.
 * Business Intent:
 *  - When compact mode is enabled, embedded data URI base64 images are dynamically replaced
 *    with streaming proxy URLs to drastically reduce payload bandwidth.
 * Response: 200 OK or 404 Not Found.
 */
export const getStoreProfile = catchAsync(async (_req: Request, res: Response) => {
	const seller = await getStoreSeller();
	if (!seller) {
		return res.status(404).json({ success: false, message: 'Store profile not set up yet' });
	}
	res.status(200).json({ success: true, data: seller });
});

export const getSellerByEmail = catchAsync(async (req: Request, res: Response) => {
	const { email } = req.params;

	const compact = req.query.compact === 'true';
	let result = (await SellerService.getSellerByEmail(email, compact)) as unknown as StorefrontSeller | null;

	if (!result) {
		return sendResponse(res, {
			statusCode: httpStatus.NOT_FOUND,
			success: false,
			message: '❌ Seller not found with this email',
			data: null,
		});
	}

	if (compact) {
		res.set('Cache-Control', 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400');
		const resultObject = result;
		if (resultObject.brand?.logo?.startsWith('data:')) {
			result = {
				...resultObject,
				brand: {
					...resultObject.brand,
					logo: `${req.protocol}://${req.get('host')}/api/seller/media/${resultObject._id}/logo`,
				},
			};
		}
	}

	// Only the owning seller or an admin may see commission / PAN / CIN / GSTIN.
	const caller = await resolveOptionalSellerUser(req);
	const isOwnerOrAdmin = caller && (caller.role === 'admin' || caller.email?.toLowerCase() === email.trim().toLowerCase());
	if (!isOwnerOrAdmin) {
		result = stripSensitiveSellerFields(result);
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: '✅ Seller profile retrieved successfully',
		data: result,
	});
});

/**
 * Controller: SellerController.extendSellerValidity
 * Description: Extends or sets an explicit expiration date for a seller's platform membership.
 * User Context:
 *  - Restricted to authenticated administrators (`adminMiddleware`).
 * URL Parameters:
 *  - `email`: Target seller account email.
 * Body:
 *  - `targetDate`: (optional) Explicit ISO Date string to set as the expiration timestamp.
 *  - `extraDays`: (optional) Number of days to add to or subtract from current expiration.
 * Response: 200 OK with updated seller document.
 */
export const extendSellerValidity = catchAsync(async (req: Request, res: Response) => {
	const { email } = req.params;
	const { extraDays, targetDate } = req.body;

	if (targetDate) {
		const parsedDate = new Date(targetDate);
		if (isNaN(parsedDate.getTime())) {
			throw new Error('❌ Please provide a valid date format for targetDate');
		}
		const { Seller: SellerModel } = await import('./seller.model');
		await SellerModel.updateOne({ userEmail: email }, { $set: { validTill: parsedDate } });
		const result = await SellerModel.findOne({ userEmail: email });
		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: `✅ Seller validity set to ${parsedDate.toLocaleDateString()}`,
			data: result,
		});
		return;
	}

	if (extraDays === undefined || typeof extraDays !== 'number' || extraDays === 0) {
		throw new Error('❌ Please provide a valid non-zero number for extraDays');
	}

	const result = await SellerService.extendSellerValidity(email, extraDays);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: `✅ Seller validity ${extraDays > 0 ? 'extended' : 'reduced'} by ${Math.abs(extraDays)} day(s)`,
		data: result,
	});
});

/**
 * Controller: SellerController.getAllSellers
 * Description: Retrieves all marketplace sellers with real-time aggregated product counts and followers.
 * Query Parameters:
 *  - `page`: Page number (default: 1).
 *  - `limit`: Items per page (default: 100).
 *  - `compact`: 'true' | 'false' for lightweight directory listings.
 *  - `withProducts`: 'true' filters out vendors who have 0 active products.
 * Response: 200 OK with seller list and aggregated metrics.
 */
export const getAllSellers = async (req: Request, res: Response) => {
	try {
		let sellers = await SellerService.getAllSellers(req.query);
		if (req.query.compact === 'true') {
			res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
			const apiBase = `${req.protocol}://${req.get('host')}/api`;
			sellers = sellers.map((seller) => ({
				...seller,
				brand: {
					...seller.brand,
					logo: seller.brand?.logo?.startsWith('data:')
						? `${apiBase}/seller/media/${seller._id}/logo`
						: seller.brand?.logo,
					banner: seller.brand?.banner?.startsWith('data:')
						? `${apiBase}/seller/media/${seller._id}/banner`
						: seller.brand?.banner,
				},
			}));
		}

		// Commission / PAN / CIN / GSTIN are visible only to admins; strip for everyone else.
		const caller = await resolveOptionalSellerUser(req);
		if (caller?.role !== 'admin') {
			sellers = sellers.map((seller) => stripSensitiveSellerFields(seller as Record<string, unknown>)) as typeof sellers;
		}

		res.status(200).json({
			success: true,
			message: 'All sellers fetched successfully',
			data: sellers,
		});
	} catch (error) {
		res.status(500).json({
			success: false,
			message: 'Failed to fetch sellers',
			error: error instanceof Error ? error.message : 'Unknown error',
		});
	}
};

/**
 * Controller: SellerController.getSellerMedia
 * Description: Serves or redirects seller branding assets (logo or banner).
 * URL Parameters:
 *  - `id`: MongoDB ObjectId of the target Seller.
 *  - `kind`: 'logo' | 'banner'.
 * Business Intent:
 *  - If the asset is stored as an inline base64 Data URI, decodes it into a binary buffer,
 *    sets the appropriate Content-Type, and adds an immutable 1-year cache header.
 *  - If stored in an authorized AWS S3 bucket, validates URL origins and issues a 302 redirect.
 */
export const getSellerMedia = catchAsync(async (req: Request, res: Response) => {
	const kind = req.params.kind as 'logo' | 'banner';
	if (kind !== 'logo' && kind !== 'banner') {
		return res.status(httpStatus.BAD_REQUEST).json({ success: false, message: 'Invalid media type' });
	}

	const media = await SellerService.getSellerMedia(req.params.id, kind);
	if (!media) return res.status(httpStatus.NOT_FOUND).end();

	const dataUrl = media.match(/^data:([^;]+);base64,([\s\S]+)$/);
	if (dataUrl) {
		res.set('Content-Type', dataUrl[1]);
		res.set('Cache-Control', 'public, max-age=31536000, immutable');
		return res.send(Buffer.from(dataUrl[2], 'base64'));
	}

	if (!isManagedSellerMediaUrl(media, config.aws.s3_bucket, config.aws.region)) {
		return res.status(httpStatus.NOT_FOUND).end();
	}
	return res.redirect(302, media);
});

/**
 * Controller: SellerController.getSellerRating
 * Description: Computes live average customer rating and total review counts for a seller.
 * URL Parameters:
 *  - `email`: Target seller account email.
 * Response: 200 OK with `{ averageRating: number, totalReviews: number }`.
 */
export const getSellerRating = catchAsync(async (req: Request, res: Response) => {
	const { email } = req.params;

	if (!email) {
		return res.status(400).json({ message: 'Email is required' });
	}

	const result = await SellerService.getSellerRating(email);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Seller rating fetched successfully',
		data: result,
	});
});

/**
 * Controller: SellerController.getSellerBySlug
 * Description: Retrieves storefront information using the merchant's unique SEO URL slug.
 * URL Parameters:
 *  - `slug`: Brand vanity slug (e.g. 'bosch-power-tools').
 * Query Parameters:
 *  - `compact`: 'true' | 'false' for optimized header and banner rendering.
 * Response: 200 OK with seller storefront profile or 404 if not found.
 */
const getSellerBySlug = catchAsync(async (req: Request, res: Response) => {
	const { slug } = req.params;

	if (!slug) {
		return res.status(400).json({ message: 'Slug is required' });
	}

	const compact = req.query.compact === 'true';
	let result = (await SellerService.getSellerBySlug(slug, compact)) as unknown as StorefrontSeller | null;

	if (!result) {
		return res.status(404).json({ message: 'Seller not found' });
	}

	if (compact) {
		res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
		const apiBase = `${req.protocol}://${req.get('host')}/api`;
		result = {
			...result,
			brand: {
				...result.brand,
				logo: result.brand?.logo?.startsWith('data:')
					? `${apiBase}/seller/media/${result._id}/logo`
					: result.brand?.logo,
				banner: result.brand?.banner?.startsWith('data:')
					? `${apiBase}/seller/media/${result._id}/banner`
					: result.brand?.banner,
			},
		};
	}

	// Only the owning seller or an admin may see commission / PAN / CIN / GSTIN.
	const caller = await resolveOptionalSellerUser(req);
	const ownerEmail = (result as { userEmail?: string }).userEmail?.toLowerCase();
	const isOwnerOrAdmin = caller && (caller.role === 'admin' || (caller.email && caller.email.toLowerCase() === ownerEmail));
	if (!isOwnerOrAdmin) {
		result = stripSensitiveSellerFields(result);
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Seller profile fetched by slug successfully',
		data: result,
	});
});

/**
 * Controller: SellerController.updateSellerProfile
 * Description: Updates storefront brand details, physical address, phone/WhatsApp, and social links.
 * User Context & Authorization:
 *  - Asserts that caller is either an Administrator OR the seller updating their own profile (`req.user.email === email`).
 * URL Parameters:
 *  - `email`: Target seller email.
 * Response: 200 OK with updated profile document, or 403 Forbidden.
 */
export const updateSellerProfile = catchAsync(async (req: Request, res: Response) => {
	const { email } = req.params;
	const data = req.body;

	if (req.user.role !== 'admin' && req.user.email !== email) {
		return sendResponse(res, {
			statusCode: httpStatus.FORBIDDEN,
			success: false,
			message: '❌ You are not authorized to update this seller profile',
			data: null,
		});
	}

	// Non-admin sellers cannot self-assign verification, validity, or change their block/commission status
	if (req.user.role !== 'admin') {
		if (data.brand) {
			delete data.brand.verified;
		}
		delete data.commissionPercentage;
		delete data.validTill;
		delete data.isBlocked;
		delete data.status;
	}

	if (data.brand?.gstin && !isValidGSTIN(data.brand.gstin)) {
		throw new AppError(httpStatus.BAD_REQUEST, 'Invalid GSTIN format. Must be a valid 15-character Indian GSTIN');
	}
	if (data.brand?.pan && !isValidPAN(data.brand.pan)) {
		throw new AppError(httpStatus.BAD_REQUEST, 'Invalid PAN format. Must be a valid 10-character PAN');
	}

	const result = await SellerService.updateProfile(email, data);

	AuditService.log({
		userId: req.user?._id?.toString(),
		userEmail: req.user?.email,
		role: req.user?.role,
		action: 'SELLER_PROFILE_UPDATED',
		resource: 'Seller',
		resourceId: email,
		details: { updatedKeys: Object.keys(data || {}) },
		ipAddress: req.ip,
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: '✅ Seller profile updated successfully',
		data: result,
	});
});

/**
 * Controller: SellerController.updateCommissionRate
 * Description: Adjusts marketplace commission percentage for a seller on the commission model.
 * User Context:
 *  - Restricted to administrators (`req.user.role === 'admin'`).
 *  - `req.user.email`: Recorded in `commissionHistory.changedBy` for audit compliance.
 * URL Parameters:
 *  - `email`: Target seller account email.
 * Body:
 *  - `percentage`: New commission rate (0 to 100).
 *  - `effectiveDate`: Timestamp when the new rate becomes applicable.
 *  - `reason`: Justification for adjustment.
 * Business Intent:
 *  - Updates the seller's active commission percentage and appends an entry to `commissionHistory`.
 *  - Dispatches an automated in-app and email commission notification to the seller.
 * Response: 200 OK.
 */
export const updateCommissionRate = catchAsync(async (req: Request, res: Response) => {
	const { email } = req.params;
	const { percentage, effectiveDate, reason } = req.body;
	const changedBy = req.user?.email || 'Admin';

	if (!percentage || typeof percentage !== 'number' || percentage < 0 || percentage > 100) {
		throw new Error('❌ Please provide a valid percentage between 0 and 100');
	}

	if (!effectiveDate) {
		throw new Error('❌ Effective date is required');
	}

	const currentSeller = await SellerService.getSellerByEmail(email);
	if (!currentSeller) {
		throw new Error('❌ Seller not found');
	}

	const oldPercentage = currentSeller.commissionPercentage || 0;

	const result = await SellerService.updateCommissionRate(
		email,
		percentage,
		new Date(effectiveDate),
		changedBy,
		reason
	);

	try {
		const { NotificationService } = await import('../notification/notification.service');
		await NotificationService.createCommissionNotification(
			email,
			oldPercentage,
			percentage,
			new Date(effectiveDate),
			reason || 'Rate updated by admin',
			changedBy
		);
	} catch (notificationError) {
		logger.error('Failed to send commission notification:', notificationError);
		// Non-blocking: Avoid failing the main transaction if notification dispatch throws
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: '✅ Commission rate updated successfully and notification sent to seller',
		data: result,
	});
});

/**
 * Controller: SellerController.verifySeller
 * Description: Sets or revokes verified business badge (`brand.verified`) on a seller profile.
 * User Context:
 *  - Admin only.
 * URL Parameters:
 *  - `email`: Target seller account email.
 * Body:
 *  - `verified`: Boolean (default: true).
 * Business Intent:
 *  - Updates `brand.verified` in Seller profile.
 *  - If verified=true, also updates corresponding `SellerRequest` records to 'approved'.
 * Response: 200 OK.
 */
export const verifySeller = catchAsync(async (req: Request, res: Response) => {
	const { email } = req.params;
	const decodedEmail = decodeURIComponent(email || '').trim();
	const verified = req.body?.verified !== undefined ? Boolean(req.body.verified) : true;

	const escapedEmail = decodedEmail.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
	const emailRegex = new RegExp(`^${escapedEmail}$`, 'i');

	const result = await Seller.findOneAndUpdate(
		{ userEmail: emailRegex },
		{ $set: { 'brand.verified': verified } },
		{ new: true }
	);
	if (!result) throw new AppError(httpStatus.NOT_FOUND, 'Seller not found');

	try {
		const { SellerRequest } = await import('../sellerRequest/sellerRequest.model');
		if (verified) {
			await SellerRequest.updateMany(
				{ email: emailRegex },
				{ $set: { status: 'approved' } }
			);
		}
	} catch {
		// Ignore if SellerRequest is not found
	}

	AuditService.log({
		userId: req.user?._id?.toString(),
		userEmail: req.user?.email,
		role: req.user?.role,
		action: 'SELLER_VERIFICATION_TOGGLED',
		resource: 'Seller',
		resourceId: email,
		details: { verified },
		ipAddress: req.ip,
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: verified ? '✅ Seller verified successfully' : '✅ Seller verification removed',
		data: result,
	});
});

/**
 * Controller: SellerController.syncVerificationStatus
 * Description: Batch syncs verification status across all sellers with approved onboarding requests.
 * User Context:
 *  - Admin only.
 * Response: 200 OK with count of updated seller profiles.
 */
export const syncVerificationStatus = catchAsync(async (req: Request, res: Response) => {
	const result = await SellerService.syncVerificationWithRequests();

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: `✅ Synced verification status for ${result.updated} sellers`,
		data: result,
	});
});

/**
 * Controller: SellerController.getPickupLocationStatus
 * Description: Inspects whether the calling seller has registered a warehouse pickup location with Shiprocket.
 * User Context:
 *  - Authenticated Seller: Isolated to `req.user.email`.
 * Response: 200 OK with registration boolean, pickup location nickname, and warehouse address.
 */
export const getPickupLocationStatus = catchAsync(async (req: Request, res: Response) => {
	const seller = req.user?.role === 'admin' ? await getStoreSeller() : await Seller.findOne({ userEmail: req.user?.email });
	if (!seller) {
		throw new AppError(httpStatus.NOT_FOUND, 'Seller profile not found');
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Pickup location status retrieved',
		data: {
			registered: Boolean(seller.shiprocketPickupLocation),
			pickupLocation: seller.shiprocketPickupLocation || null,
			address: seller.brand?.address || null,
		},
	});
});

/**
 * Controller: SellerController.syncPickupLocation
 * Description: Registers or synchronizes the seller's physical warehouse address with Shiprocket API.
 * User Context:
 *  - Authenticated Seller: Isolated to `req.user.email`.
 * Response: 200 OK with the generated or retrieved Shiprocket pickup location nickname.
 */
export const syncPickupLocation = catchAsync(async (req: Request, res: Response) => {
	const seller = req.user?.role === 'admin' ? await getStoreSeller() : await Seller.findOne({ userEmail: req.user?.email });
	if (!seller) {
		throw new AppError(httpStatus.NOT_FOUND, 'Seller profile not found');
	}

	const { getOrCreatePickupLocation } = await import('../shiprocket/pickupLocation.service');
	const pickupLocation = await getOrCreatePickupLocation(seller);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Pickup location synced with Shiprocket',
		data: { pickupLocation },
	});
});

/**
 * Controller: SellerController.toggleBlockSeller
 * Description: Toggles administrative block on a seller account and cascades product deactivation.
 * User Context:
 *  - Admin only.
 * URL Parameters:
 *  - `email`: Target seller account email.
 * Body:
 *  - `isBlocked`: (optional) Explicit boolean. If omitted, toggles current state.
 * Business Intent:
 *  1. Updates `isBlocked` and `status` ('blocked' vs 'active') on the Seller document.
 *  2. Syncs `isBlocked` flag to the corresponding User record in the auth collection.
 *  3. Cascades catalog state: If blocking, bulk deactivates all active products (`status: 'inactive'`)
 *     so buyers cannot purchase unfulfillable stock. If unblocking, reactivates products to `'active'`.
 * Response: 200 OK with updated seller document and count of affected products.
 */
export const toggleBlockSeller = catchAsync(async (req: Request, res: Response) => {
	const { email } = req.params;
	const decodedEmail = decodeURIComponent(email || '').trim();
	const escapedEmail = decodedEmail.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
	const emailRegex = new RegExp(`^${escapedEmail}$`, 'i');

	const seller = await Seller.findOne({ userEmail: emailRegex });
	if (!seller) {
		throw new AppError(httpStatus.NOT_FOUND, 'Seller profile not found');
	}

	const requestedBlocked =
		req.body?.isBlocked !== undefined
			? Boolean(req.body.isBlocked)
			: !seller.isBlocked;

	const updatedSeller = await Seller.findOneAndUpdate(
		{ userEmail: emailRegex },
		{ $set: { isBlocked: requestedBlocked, status: requestedBlocked ? 'blocked' : 'active' } },
		{ new: true }
	);

	try {
		const { User } = await import('../user/user.model');
		await User.updateMany(
			{ email: emailRegex },
			{ $set: { isBlocked: requestedBlocked } }
		);
	} catch {
		// Ignore if User update fails
	}

	const Product = (await import('../product/product.model')).default;
	let updatedProductsCount = 0;
	if (requestedBlocked) {
		// Blocking seller: deactivates all catalog products to protect buyers
		const updateResult = await Product.updateMany(
			{ sellerEmail: emailRegex, isDeleted: { $ne: true } },
			{ $set: { status: 'inactive' } }
		);
		updatedProductsCount = updateResult.modifiedCount;
	} else {
		// Unblocking seller: reactivates catalog products
		const updateResult = await Product.updateMany(
			{ sellerEmail: emailRegex, isDeleted: { $ne: true } },
			{ $set: { status: 'active' } }
		);
		updatedProductsCount = updateResult.modifiedCount;
	}

	AuditService.log({
		userId: req.user?._id?.toString(),
		userEmail: req.user?.email,
		role: req.user?.role,
		action: requestedBlocked ? 'SELLER_BLOCKED' : 'SELLER_UNBLOCKED',
		resource: 'Seller',
		resourceId: email,
		details: { isBlocked: requestedBlocked, affectedProducts: updatedProductsCount },
		ipAddress: req.ip,
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: requestedBlocked
			? `🚫 Seller blocked & ${updatedProductsCount} active products deactivated`
			: `✅ Seller activated & ${updatedProductsCount} products reactivated`,
		data: {
			seller: updatedSeller,
			isBlocked: requestedBlocked,
			affectedProducts: updatedProductsCount,
		},
	});
});

export const SellerController = {
	getStoreProfile,
	createSellerProfile,
	updateSellerProfile,
	getSellerByEmail,
	extendSellerValidity,
	getSellerRating,
	getSellerBySlug,
	getAllSellers,
	getSellerMedia,
	updateCommissionRate,
	syncVerificationStatus,
	verifySeller,
	toggleBlockSeller,
	getPickupLocationStatus,
	syncPickupLocation,
};

