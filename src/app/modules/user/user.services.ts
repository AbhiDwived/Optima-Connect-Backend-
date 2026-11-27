import httpStatus from "http-status";
import AppError from "../../errors/AppError";
import { USER_ROLE } from "./user.constants";
import { TUser } from "./user.interface";
import { User } from "./user.model";
import { normalizePhoneE164 } from "../../utils/phone";
import { requestActionOtp, verifyActionOtp, ACTION_OTP_SELECT_FIELDS } from "../../utils/actionOtp";
import { logAdminAction } from "../adminAuditLog/adminAuditLog.service";
import { emailShell, statusPill } from "../../utils/emailLayout";
import { NotificationDispatcher } from "../../notifications/notificationService";
import logger from '../../utils/logger';

/**
 * Helper: notifyRoleChangeEmail
 * 
 * Purpose:
 * Sends an immediate transactional email notification to the account holder whenever
 * an administrator changes their platform role (e.g. promoted to 'admin' or 'seller').
 * 
 * Non-Blocking Design:
 * Dispatched asynchronously with a chained `.catch()` so that notification failures
 * do not roll back the database role update.
 */
const notifyRoleChangeEmail = (to: string, newRole: string) => {
	NotificationDispatcher.notifyEmail({
		event: `user.role-changed-${newRole}`,
		to,
		subject: 'Your Account Role Has Changed',
		html: emailShell(
			`
				${statusPill(newRole.charAt(0).toUpperCase() + newRole.slice(1), 'brand')}
				<p style="margin:18px 0 0;">Your Optima Connect account role has been updated to <strong>${newRole}</strong>.</p>
			`,
			{ eyebrow: 'Account Update', title: 'Your account role has changed' }
		),
	}).catch((err) => logger.error('Role change email failed:', err?.message));
};

/**
 * Service: getProfile
 * 
 * Retrieves account profile details for a given user ID.
 * Excludes the password hash and returns a lean JavaScript object for maximum read performance.
 */
export const getProfile = async (userId: string) => {
	return await User.findById(userId).select("-password").lean(); 
};

export interface GetAllUsersQuery {
	page?: number | string;
	limit?: number | string;
	searchTerm?: string;
	search?: string;
	role?: string;
	sortBy?: string;
	all?: boolean | string;
}

/**
 * Service: getAllUsers
 * 
 * Retrieves registered users with server-side pagination (default 36/page),
 * multi-field search, role/active status filtering, and sorting.
 * Concurrently calculates platform-wide metric stats.
 */
export const getAllUsers = async (query: GetAllUsersQuery = {}) => {
	const isAll = query.all === 'true' || query.all === true || query.limit === '0' || query.limit === 'all';
	const page = Math.max(1, Number(query.page) || 1);
	const limit = Math.max(1, Number(query.limit) || 36);
	const skip = (page - 1) * limit;

	const filter: Record<string, unknown> = {};

	// Search filter (across name, email, phone, companyName, legalName, address)
	const rawSearch = (query.searchTerm || query.search || '').trim();
	if (rawSearch) {
		const safeSearch = rawSearch.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
		const searchRegex = new RegExp(safeSearch, 'i');
		filter.$or = [
			{ name: searchRegex },
			{ email: searchRegex },
			{ phone: searchRegex },
			{ companyName: searchRegex },
			{ legalName: searchRegex },
			{ address: searchRegex },
		];
	}

	// Role / Active filter
	if (query.role === 'active') {
		const cutoff = new Date(Date.now() - 3 * 60 * 1000);
		filter.lastActiveAt = { $gte: cutoff };
	} else if (query.role && ['user', 'seller', 'admin', 'marketing'].includes(query.role)) {
		filter.role = query.role;
	}

	// Sorting
	let sortQuery: Record<string, 1 | -1> = { _id: -1 };
	if (query.sortBy === 'recently-active') {
		sortQuery = { lastActiveAt: -1, _id: -1 };
	} else if (query.sortBy === 'newest') {
		sortQuery = { _id: -1 };
	} else if (query.sortBy === 'oldest') {
		sortQuery = { _id: 1 };
	} else if (query.sortBy === 'name-asc') {
		sortQuery = { name: 1 };
	} else if (query.sortBy === 'role') {
		sortQuery = { role: 1, _id: -1 };
	}

	// Concurrently query matching paginated records, matching count, and overall KPI metrics
	const cutoffOnline = new Date(Date.now() - 3 * 60 * 1000);

	const [matchingUsers, totalMatching, totalCount, onlineCount, customerCount, sellerCount, adminCount] =
		await Promise.all([
			isAll
				? User.find(filter).select('-password').sort(sortQuery)
				: User.find(filter).select('-password').sort(sortQuery).skip(skip).limit(limit),
			User.countDocuments(filter),
			User.countDocuments(),
			User.countDocuments({ lastActiveAt: { $gte: cutoffOnline } }),
			User.countDocuments({ role: USER_ROLE.user }),
			User.countDocuments({ role: USER_ROLE.seller }),
			User.countDocuments({ role: USER_ROLE.admin }),
		]);

	const total = totalMatching;
	const totalPage = isAll ? 1 : Math.ceil(total / limit) || 1;

	return {
		meta: {
			page: isAll ? 1 : page,
			limit: isAll ? total : limit,
			total,
			totalPage,
			stats: {
				total: totalCount,
				online: onlineCount,
				customers: customerCount,
				sellers: sellerCount,
				admins: adminCount,
			},
		},
		users: matchingUsers,
	};
};

/**
 * Service: deleteUser
 * 
 * Permanently deletes a user record by ID.
 * Throws an error if the user does not exist.
 */
export const deleteUser = async (userId: string) => {
	const deletedUser = await User.findByIdAndDelete(userId);
	if (!deletedUser) throw new Error("User not found");
	return deletedUser;
};

/**
 * Service: makeAdmin
 * 
 * Promotes a target user account to the 'admin' superuser role.
 * 
 * Workflow & Audit:
 * 1. Atomically updates `role` to 'admin'.
 * 2. Emits an immutable administrative audit log via `logAdminAction`.
 * 3. Dispatches a transactional email informing the user of their new administrative status.
 */
export const makeAdmin = async (userId: string, performedBy: { id: string; email: string }) => {
	const updatedUser = await User.findByIdAndUpdate(
		userId,
		{ role: USER_ROLE.admin },
		{ new: true }
	).select("-password");

	if (!updatedUser) throw new Error("User not found");

	logAdminAction({
		adminId: performedBy.id,
		adminEmail: performedBy.email,
		action: 'role-change:admin',
		targetType: 'User',
		targetId: userId,
		details: { newRole: 'admin' },
	});

	notifyRoleChangeEmail(updatedUser.email, 'admin');

	return updatedUser;
};

/**
 * Service: makeseller
 * 
 * Changes a target user account role to 'seller', granting access to vendor features.
 * 
 * Workflow & Audit:
 * 1. Atomically updates `role` to 'seller'.
 * 2. Emits an immutable administrative audit log via `logAdminAction`.
 * 3. Dispatches a transactional email confirming vendor authorization.
 */
export const makeseller = async (userId: string, performedBy: { id: string; email: string }) => {
	const updatedUser = await User.findByIdAndUpdate(
		userId,
		{ role: USER_ROLE.seller },
		{ new: true }
	).select("-password");

	if (!updatedUser) throw new Error("User not found");

	logAdminAction({
		adminId: performedBy.id,
		adminEmail: performedBy.email,
		action: 'role-change:seller',
		targetType: 'User',
		targetId: userId,
		details: { newRole: 'seller' },
	});

	notifyRoleChangeEmail(updatedUser.email, 'seller');

	return updatedUser;
};

/**
 * Whitelist of permissible self-service profile fields.
 * Explicitly excludes security-critical fields (`role`, `email`, `phone`, `password`, `isPhoneVerified`).
 */
const PROFILE_UPDATABLE_FIELDS = [
	'name', 'gender', 'address', 'gstin', 'pan', 'cin', 'companyName', 'legalName', 'billingAddress',
] as const;

/**
 * Service: updateProfile
 * 
 * Applies partial updates to a user's profile based strictly on the allowed field whitelist.
 * Protects against mass assignment vulnerabilities.
 */
export const updateProfile = async (userId: string, updateData: Partial<TUser>) => {
	const dataToUpdate: Partial<TUser> = {};
	for (const field of PROFILE_UPDATABLE_FIELDS) {
		if (updateData[field] !== undefined) {
			(dataToUpdate as Record<string, unknown>)[field] = updateData[field];
		}
	}

	const updatedUser = await User.findByIdAndUpdate(userId, dataToUpdate, { new: true }).select("-password");
	if (!updatedUser) throw new Error("User not found");
	return updatedUser;
};

/**
 * Service: requestPhoneChange
 * 
 * Initiates a secure two-factor verification flow to update the user's primary phone number.
 * 
 * Security Controls:
 * 1. Normalizes the target number to E.164 format.
 * 2. Verifies that the new number is not already tied to another registered account (preventing collisions).
 * 3. Verifies that the proposed number is not identical to their current phone number.
 * 4. Stashes the target number in `user.pendingPhone` without modifying the active `user.phone`.
 * 5. Generates and sends a 6-digit Action OTP via SMS through `requestActionOtp`.
 */
export const requestPhoneChange = async (userId: string, newPhone: string) => {
	const normalizedPhone = normalizePhoneE164(newPhone);

	const inUse = await User.findOne({ phone: normalizedPhone });
	if (inUse && inUse._id.toString() !== userId) {
		throw new AppError(httpStatus.CONFLICT, 'This phone number is already in use by another account');
	}

	const user = await User.findById(userId).select(`phone ${ACTION_OTP_SELECT_FIELDS}`);
	if (!user) throw new AppError(httpStatus.NOT_FOUND, 'User not found');

	if (user.phone === normalizedPhone) {
		throw new AppError(httpStatus.BAD_REQUEST, 'This is already your current phone number');
	}

	user.pendingPhone = normalizedPhone;
	const { smsDelivered } = await requestActionOtp(
		user,
		'phone-change',
		normalizedPhone,
		'user.phone-change-otp',
		'user.phone-change-otp',
	);

	return { message: 'OTP sent to your new phone number', smsDelivered };
};

/**
 * Service: confirmPhoneChange
 * 
 * Validates the SMS Action OTP and finalizes the phone number change.
 * 
 * Workflow:
 * 1. Validates that a phone change request is currently pending (`user.pendingPhone`).
 * 2. Cryptographically verifies the 6-digit OTP code against brute-force rate limits via `verifyActionOtp`.
 * 3. Promotes `user.pendingPhone` to `user.phone`.
 * 4. Clears `user.pendingPhone` staging state.
 * 5. Sets `isPhoneVerified = true` and persists changes.
 */
export const confirmPhoneChange = async (userId: string, otp: string) => {
	const user = await User.findById(userId).select(`pendingPhone ${ACTION_OTP_SELECT_FIELDS}`);
	if (!user) throw new AppError(httpStatus.NOT_FOUND, 'User not found');

	if (!user.pendingPhone) {
		throw new AppError(httpStatus.BAD_REQUEST, 'No phone change request is pending');
	}

	await verifyActionOtp(user, 'phone-change', otp);

	user.phone = user.pendingPhone;
	user.pendingPhone = undefined;
	user.isPhoneVerified = true;
	await user.save();

	return { message: 'Phone number updated successfully' };
};

/**
 * Service: recordHeartbeat
 * 
 * Updates the user's `lastActiveAt` timestamp and stores client device info (capped at 150 characters)
 * to maintain live presence observability.
 */
export const recordHeartbeat = async (userId: string, deviceInfo?: string) => {
	const update: Record<string, unknown> = { lastActiveAt: new Date() };
	if (deviceInfo) {
		update.lastActiveDevice = deviceInfo.slice(0, 150);
	}
	return await User.findByIdAndUpdate(userId, update, { new: true }).select("-password");
};

/**
 * Service: recordOffline
 * 
 * Records the final active timestamp and unsets client device on disconnect or logout.
 */
export const recordOffline = async (userId: string) => {
	return await User.findByIdAndUpdate(
		userId,
		{ $set: { lastActiveAt: new Date() }, $unset: { lastActiveDevice: 1 } },
		{ new: true }
	).select("-password");
};

/**
 * Service: getActiveUsers
 * 
 * Computes online user statistics and retrieves active user profiles within a configurable
 * sliding time window (default 2 minutes).
 * 
 * Performance:
 * Uses `Promise.all` to concurrently query the active users list alongside distinct count
 * aggregations for total, retail users, sellers, and administrators.
 */
export const getActiveUsers = async (query: { role?: string; minutes?: number; all?: boolean }) => {
	const minutesThreshold = query.minutes !== undefined ? Number(query.minutes) : 2;
	const cutoff = new Date(Date.now() - minutesThreshold * 60 * 1000);

	const filter: Record<string, unknown> = {};
	if (!query.all && minutesThreshold > 0) {
		filter.lastActiveAt = { $gte: cutoff };
	} else if (!query.all) {
		filter.lastActiveAt = { $gte: cutoff };
	}

	if (query.role && ['user', 'seller', 'admin'].includes(query.role)) {
		filter.role = query.role;
	}

	const [activeUsersList, totalActiveCount, userCount, sellerCount, adminCount] = await Promise.all([
		User.find(filter)
			.select("name email phone role address lastActiveAt lastActiveDevice isEmailVerified isPhoneVerified")
			.sort({ lastActiveAt: -1 })
			.lean(),
		User.countDocuments({ lastActiveAt: { $gte: cutoff } }),
		User.countDocuments({ lastActiveAt: { $gte: cutoff }, role: USER_ROLE.user }),
		User.countDocuments({ lastActiveAt: { $gte: cutoff }, role: USER_ROLE.seller }),
		User.countDocuments({ lastActiveAt: { $gte: cutoff }, role: USER_ROLE.admin }),
	]);

	return {
		stats: {
			totalActive: totalActiveCount,
			activeUsers: userCount,
			activeSellers: sellerCount,
			activeAdmins: adminCount,
			windowMinutes: minutesThreshold,
		},
		users: activeUsersList,
	};
};

export const UserServices = {
	getAllUsers,
	deleteUser,
	makeAdmin,
	updateProfile,
	getProfile,
	makeseller,
	requestPhoneChange,
	confirmPhoneChange,
	recordHeartbeat,
	recordOffline,
	getActiveUsers,
};
