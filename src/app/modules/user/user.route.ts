import express from "express";
import authenticate from "../../middlewares/authenticate";
import roleAuthorization from "../../middlewares/roleAuthorization";
import { UserControllers } from "./user.controller";
import validateRequest from "../../middlewares/validateRequest";
import { UserValidation } from "./user.validation";

const router = express.Router();

/**
 * Route: GET /me
 * Description: Retrieve current authenticated user's profile and account settings.
 * Security & Permissions:
 * - Requires valid JWT authentication (`authenticate` middleware).
 * - Scoped strictly to the caller's session (`req.user._id`).
 */
router.get("/me", authenticate, UserControllers.getProfile);

/**
 * Route: PATCH /me
 * Description: Update non-sensitive profile fields (display name, address, business tax info).
 * Security & Permissions:
 * - Requires authentication (`authenticate`).
 * - Validated against `UpdateProfileValidationSchema` to prevent tampering with `role`, `email`, or `phone`.
 */
router.patch("/me", authenticate, validateRequest(UserValidation.UpdateProfileValidationSchema), UserControllers.updateProfile);

/**
 * Route: POST /me/phone/request-change
 * Description: Initiate a phone number update request by sending an SMS Action OTP to the new phone.
 * Security & Permissions:
 * - Requires authentication (`authenticate`).
 * - Validates format with `RequestPhoneChangeValidationSchema`.
 * - Prevents collision if phone is already bound to another account.
 */
router.post(
	"/me/phone/request-change",
	authenticate,
	validateRequest(UserValidation.RequestPhoneChangeValidationSchema),
	UserControllers.requestPhoneChange,
);

/**
 * Route: POST /me/phone/confirm-change
 * Description: Confirm and finalize phone number update by verifying the 6-digit SMS OTP.
 * Security & Permissions:
 * - Requires authentication (`authenticate`).
 * - Validates 6-digit OTP structure with `ConfirmPhoneChangeValidationSchema`.
 * - Commits the new phone number and marks `isPhoneVerified = true`.
 */
router.post(
	"/me/phone/confirm-change",
	authenticate,
	validateRequest(UserValidation.ConfirmPhoneChangeValidationSchema),
	UserControllers.confirmPhoneChange,
);

/**
 * Route: POST /heartbeat
 * Description: Record client activity ping to maintain real-time online presence status.
 * Security & Permissions:
 * - Requires authentication (`authenticate`).
 * - Updates user's `lastActiveAt` timestamp and parses user-agent header.
 */
router.post("/heartbeat", authenticate, UserControllers.recordHeartbeat);

/**
 * Route: POST /offline
 * Description: Explicitly mark the user as offline upon logout or client disconnection.
 * Security & Permissions:
 * - Requires authentication (`authenticate`).
 * - Unsets `lastActiveAt` and `lastActiveDevice` from database record.
 */
router.post("/offline", authenticate, UserControllers.recordOffline);

/**
 * Route: GET /active-users
 * Description: Retrieve live statistics and list of currently online users within a time window.
 * Security & Permissions:
 * - Restricted strictly to administrators (`roleAuthorization('admin')`).
 * - Supports optional query filters: `role`, `minutes` sliding window, and `all`.
 */
router.get("/active-users", authenticate, roleAuthorization('admin'), UserControllers.getActiveUsers);

/**
 * Route: GET /:id
 * Description: Retrieve profile details for a specific user ID.
 * Security & Permissions:
 * - Requires authentication (`authenticate`).
 * - Authorization enforced in controller: only platform admins or the account owner can access.
 */
router.get("/:id", authenticate, UserControllers.getUserById);

/**
 * Route: GET /
 * Description: Retrieve a complete list of all registered platform users.
 * Security & Permissions:
 * - Restricted strictly to administrators (`roleAuthorization('admin')`).
 * - Password hashes are automatically excluded.
 */
router.get("/", authenticate, roleAuthorization('admin'), UserControllers.getAllUsers);

/**
 * Route: DELETE /:id
 * Description: Permanently delete a user account by unique MongoDB identifier.
 * Security & Permissions:
 * - Restricted strictly to administrators (`roleAuthorization('admin')`).
 */
router.delete("/:id", authenticate, roleAuthorization('admin'), UserControllers.deleteUser);

/**
 * Route: PATCH /:id/role
 * Description: Elevate a target user's role to 'admin'.
 * Security & Permissions:
 * - Restricted strictly to administrators (`roleAuthorization('admin')`).
 * - Automatically generates an admin audit log and sends an email notification to the user.
 */
router.patch("/:id/role", authenticate, roleAuthorization('admin'), UserControllers.makeAdmin);

/**
 * Route: PATCH /:id/role/seller
 * Description: Promote or switch a target user's role to 'seller'.
 * Security & Permissions:
 * - Restricted strictly to administrators (`roleAuthorization('admin')`).
 * - Automatically generates an admin audit log and sends an email notification to the seller.
 */
router.patch("/:id/role/seller", authenticate, roleAuthorization('admin'), UserControllers.makeseller);

export const UserRoutes = router;
