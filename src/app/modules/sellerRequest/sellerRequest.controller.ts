import { Request, Response } from 'express';
import {
	createSellerRequest,
	approveSellerRequest,
	rejectSellerRequest,
	deleteSellerRequest,
	getSellerRequests,
	getSellerRequestsByUser,
} from './sellerRequest.service';

/**
 * Controller: handleCreateSellerRequest
 * Description: Handles customer submission of a formal seller onboarding application.
 * User Context:
 *  - `req.user._id`: ID of the authenticated user applying for seller status.
 *  - `req.user.email`: Email address linked to the user account.
 * Body Parameters:
 *  - `productType`: Target product line / industrial category to sell.
 *  - `phone`: Mobile contact number.
 *  - `additionalInfo`: Extra notes or business background.
 * Response: 201 Created on success, or 400 Bad Request on failure (e.g., unverified phone, duplicate pending request).
 */
export const handleCreateSellerRequest = async (req: Request, res: Response) => {
	const { productType, additionalInfo, phone, company, gstDetails, gstin } = req.body; 
	const userId = req.user._id; 
	const email = req.user.email; 

	try {
		const request = await createSellerRequest(
			userId,
			productType,
			additionalInfo,
			phone,
			email,
			company,
			gstDetails || gstin
		);
		res.status(201).json({
			success: true,
			message: 'Seller request created successfully',
			data: request,
		});
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

/**
 * Controller: handleApproveSellerRequest
 * Description: Approves a pending seller onboarding request and sends notifications.
 * User Context:
 *  - Restricted to authenticated administrators (`adminMiddleware`).
 * URL Parameters:
 *  - `requestId`: Target SellerRequest document ID.
 * Response: 200 OK with the approved request document, or 400 on error.
 */
export const handleApproveSellerRequest = async (req: Request, res: Response) => {
	const { requestId } = req.params; 

	try {
		const request = await approveSellerRequest(requestId);
		res.status(200).json({ success: true, message: 'Seller request approved successfully', data: request });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

/**
 * Controller: handleRejectSellerRequest
 * Description: Rejects a pending seller onboarding application.
 * User Context:
 *  - Restricted to authenticated administrators (`adminMiddleware`).
 * URL Parameters:
 *  - `requestId`: Target SellerRequest document ID.
 * Response: 200 OK with the rejected request document, or 400 on error.
 */
export const handleRejectSellerRequest = async (req: Request, res: Response) => {
	const { requestId } = req.params; 

	try {
		const request = await rejectSellerRequest(requestId);
		res.status(200).json({ success: true, message: 'Seller request rejected successfully', data: request });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

/**
 * Controller: handleGetSellerRequests
 * Description: Retrieves all seller onboarding applications across the entire platform.
 * User Context:
 *  - Restricted to authenticated administrators (`adminMiddleware`).
 * Response: 200 OK with array of populated request documents, or 500 on server error.
 */
export const handleGetSellerRequests = async (req: Request, res: Response) => {
	try {
		const requests = await getSellerRequests();
		res.status(200).json({ success: true, data: requests });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(500).json({ success: false, message: error.message });
	}
};

/**
 * Controller: handleGetOwnSellerRequests
 * Description: Retrieves all onboarding applications submitted by the currently logged-in user.
 * User Context:
 *  - `req.user._id`: Authenticated user ID (tenant isolation to own requests).
 * Response: 200 OK with list of submitted applications, or 500 on server error.
 */
export const handleGetOwnSellerRequests = async (req: Request, res: Response) => {
	const userId = req.user._id; 

	try {
		const requests = await getSellerRequestsByUser(userId);
		res.status(200).json({ success: true, data: requests });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(500).json({ success: false, message: error.message });
	}
};

/**
 * Controller: handleDeleteSellerRequest
 * Description: Permanently deletes a seller onboarding application from admin view.
 * User Context:
 *  - Restricted to authenticated administrators (adminMiddleware).
 * URL Parameters:
 *  - requestId: Target SellerRequest document ID.
 */
export const handleDeleteSellerRequest = async (req: Request, res: Response) => {
	const { requestId } = req.params; 

	try {
		const request = await deleteSellerRequest(requestId);
		res.status(200).json({ success: true, message: 'Seller request deleted successfully', data: request });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

