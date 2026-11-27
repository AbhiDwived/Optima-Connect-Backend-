
import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import { UserServices } from "./user.services";
import sendResponse from "../../utils/sendResponse";

/**
 * Controller: getProfile
 * 
 * Action:
 * Retrieves the currently authenticated user's profile and account settings.
 * 
 * Request Context:
 * - `req.user._id`: Unique MongoDB identifier of the caller extracted from the validated JWT.
 * 
 * HTTP Responses:
 * - 200 OK: Returns clean user profile object (without password).
 * - 404 Not Found: Returned if the user record no longer exists in the database.
 */
const getProfile = catchAsync(async (req, res) => {
	const user = await UserServices.getProfile(req.user._id);

	if (!user) {
		return res.status(httpStatus.NOT_FOUND).json({ message: "User not found" });
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User profile retrieved successfully",
		data: user,
	});
});

/**
 * Controller: getUserById
 * 
 * Action:
 * Retrieves account details for a specific user ID.
 * 
 * Security Guard:
 * Only platform administrators (`req.user.role === 'admin'`) or the account owner
 * (`req.user._id.toString() === id`) are authorized to view the requested record.
 * Other callers are rejected with HTTP 403 Forbidden.
 * 
 * Request Context:
 * - `req.params.id`: Target user identifier.
 * - `req.user`: Active session context for authorization.
 * 
 * HTTP Responses:
 * - 200 OK: User details returned successfully.
 * - 403 Forbidden: Caller lacks privileges to inspect this account.
 * - 404 Not Found: User does not exist.
 */
const getUserById = catchAsync(async (req, res) => {
	const { id } = req.params;

	if (req.user.role !== 'admin' && req.user._id.toString() !== id) {
		return res.status(403).json({ message: 'You are not authorized to view this user' });
	}

	const user = await UserServices.getProfile(id); 
	if (!user) {
		return res.status(404).json({ message: "User not found" });
	}
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User retrieved successfully",
		data: user,
	});
});

/**
 * Controller: getAllUsers
 * 
 * Action:
 * Retrieves all registered users in the system for administrative oversight.
 * 
 * Authorization:
 * Strictly restricted to platform administrators.
 * 
 * HTTP Responses:
 * - 200 OK: Array of all user records (passwords excluded).
 */
const getAllUsers = catchAsync(async (req, res) => {
	const result = await UserServices.getAllUsers(req.query);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "All users retrieved successfully",
		meta: result.meta,
		data: result.users,
	});
});

/**
 * Controller: deleteUser
 * 
 * Action:
 * Permanently deletes a user account from the database.
 * 
 * Authorization:
 * Strictly restricted to platform administrators.
 * 
 * Request Context:
 * - `req.params.id`: Identifier of the account to delete.
 * 
 * HTTP Responses:
 * - 200 OK: Confirmation of successful deletion.
 */
const deleteUser = catchAsync(async (req, res) => {
	const { id } = req.params;
	await UserServices.deleteUser(id);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User deleted successfully",
		data: undefined
	});
});

/**
 * Controller: makeAdmin
 * 
 * Action:
 * Promotes a target user account to the 'admin' role.
 * 
 * Request Context:
 * - `req.params.id`: Target user ID.
 * - `req.user._id`, `req.user.email`: Administrator performing the elevation (passed for audit logging).
 * 
 * Side Effects:
 * Records an immutable entry in `AdminAuditLog` and sends an email alert to the user.
 * 
 * HTTP Responses:
 * - 200 OK: Returns updated user document with role 'admin'.
 */
const makeAdmin = catchAsync(async (req, res) => {
	const { id } = req.params;
	const updatedUser = await UserServices.makeAdmin(id, { id: req.user._id, email: req.user.email });
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User role updated to admin",
		data: updatedUser,
	});
});

/**
 * Controller: makeseller
 * 
 * Action:
 * Promotes or switches a target user account to the 'seller' vendor role.
 * 
 * Request Context:
 * - `req.params.id`: Target user ID.
 * - `req.user._id`, `req.user.email`: Administrator performing the mutation (passed for audit logging).
 * 
 * Side Effects:
 * Records an immutable entry in `AdminAuditLog` and sends an email notification to the vendor.
 * 
 * HTTP Responses:
 * - 200 OK: Returns updated user document with role 'seller'.
 */
const makeseller = catchAsync(async (req, res) => {
	const { id } = req.params;
	const updatedUser = await UserServices.makeseller(id, { id: req.user._id, email: req.user.email });
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User role updated to seller",
		data: updatedUser,
	});
});

/**
 * Controller: updateProfile
 * 
 * Action:
 * Handles self-service updates to non-sensitive profile information (e.g. name, address, tax details).
 * 
 * Request Context:
 * - `req.user._id`: Active user's ID.
 * - `req.body`: Validated profile fields (whitelist filtered in service).
 * 
 * HTTP Responses:
 * - 200 OK: Returns updated user document.
 */
const updateProfile = catchAsync(async (req, res) => {
	const updatedUser = await UserServices.updateProfile(req.user._id, req.body);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Profile updated successfully",
		data: updatedUser,
	});
});

/**
 * Controller: requestPhoneChange
 * 
 * Action:
 * Initiates two-factor phone number change by issuing a 6-digit Action OTP via SMS.
 * 
 * Request Context:
 * - `req.user._id`: Active user's session identifier.
 * - `req.body.newPhone`: Proposed replacement phone number.
 * 
 * HTTP Responses:
 * - 200 OK: Confirmation that OTP was dispatched, including `smsDelivered` boolean indicator.
 * - 400 Bad Request: If new phone is identical to current phone.
 * - 409 Conflict: If new phone is already registered to another account.
 */
const requestPhoneChange = catchAsync(async (req, res) => {
	const result = await UserServices.requestPhoneChange(req.user._id, req.body.newPhone);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: { smsDelivered: result.smsDelivered },
	});
});

/**
 * Controller: confirmPhoneChange
 * 
 * Action:
 * Validates the SMS Action OTP and commits the new phone number to the account.
 * 
 * Request Context:
 * - `req.user._id`: Active user ID.
 * - `req.body.otp`: 6-digit numeric verification code.
 * 
 * HTTP Responses:
 * - 200 OK: Returns success message upon successful verification and phone update.
 * - 400 Bad Request: If OTP is expired, invalid, or no phone change request is pending.
 */
const confirmPhoneChange = catchAsync(async (req, res) => {
	const result = await UserServices.confirmPhoneChange(req.user._id, req.body.otp);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: null,
	});
});

/**
 * Controller: recordHeartbeat
 * 
 * Action:
 * Records client heartbeat telemetry to signal active user presence on the platform.
 * 
 * Request Context:
 * - `req.user._id`: Active user ID.
 * - `req.headers["user-agent"]` or `req.body.deviceInfo`: Client browser / operating system string.
 * 
 * HTTP Responses:
 * - 200 OK: Returns updated `lastActiveAt` timestamp.
 */
const recordHeartbeat = catchAsync(async (req, res) => {
	const deviceInfo = req.headers["user-agent"] || req.body.deviceInfo;
	const user = await UserServices.recordHeartbeat(req.user._id, deviceInfo);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Heartbeat recorded successfully",
		data: {
			lastActiveAt: user?.lastActiveAt,
		},
	});
});

/**
 * Controller: recordOffline
 * 
 * Action:
 * Explicitly clears presence timestamps when the user logs out or closes their session.
 * 
 * Request Context:
 * - `req.user._id`: Active user session identifier.
 * 
 * HTTP Responses:
 * - 200 OK: Success message acknowledging offline status.
 */
const recordOffline = catchAsync(async (req, res) => {
	await UserServices.recordOffline(req.user._id);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User marked offline successfully",
		data: null,
	});
});

/**
 * Controller: getActiveUsers
 * 
 * Action:
 * Retrieves real-time active user telemetry and live presence statistics for administrative monitoring.
 * 
 * Query Parameters:
 * - `role`: Optional filter by role ('user', 'seller', 'admin').
 * - `minutes`: Custom presence sliding-window threshold in minutes (defaults to 2 mins).
 * - `all`: Boolean flag to retrieve all users regardless of presence window.
 * 
 * HTTP Responses:
 * - 200 OK: Returns aggregate counts (total, users, sellers, admins) and array of matching user records.
 */
const getActiveUsers = catchAsync(async (req, res) => {
	const { role, minutes, all } = req.query;
	const result = await UserServices.getActiveUsers({
		role: role as string,
		minutes: minutes ? Number(minutes) : undefined,
		all: all === "true" || all === "1",
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Active users retrieved successfully",
		data: result,
	});
});

export const UserControllers = {
	getAllUsers,
	deleteUser,
	makeAdmin,
	getProfile,
	getUserById,
	makeseller,
	updateProfile,
	requestPhoneChange,
	confirmPhoneChange,
	recordHeartbeat,
	recordOffline,
	getActiveUsers,
};