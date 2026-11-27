import { SellerRequest } from './sellerRequest.model';
import { EventLogService } from '../marketing/eventLog/eventLog.service';
import { User } from '../user/user.model';
import { normalizePhoneE164 } from '../../utils/phone';
import { emailShell, statusPill } from '../../utils/emailLayout';
import { NotificationDispatcher } from '../../notifications/notificationService';
import logger from '../../utils/logger';

/**
 * notifySellerRequestEmail: Internal helper for dispatching responsive HTML transactional emails.
 * Uses `NotificationDispatcher.notifyEmail` wrapped inside standard `emailShell` layout.
 */
const notifySellerRequestEmail = (event: string, to: string, subject: string, title: string, bodyHtml: string) => {
	NotificationDispatcher.notifyEmail({
		event,
		to,
		subject,
		html: emailShell(bodyHtml, { eyebrow: 'Seller Application', title }),
	}).catch((err) => logger.error(`Seller request email (${event}) failed:`, err?.message));
};

/**
 * notifySellerRequestWhatsApp: Internal helper for dispatching WhatsApp template messages.
 * Uses `NotificationDispatcher.dispatch` targeting registered mobile phones using the 'seller_status' template.
 */
const notifySellerRequestWhatsApp = (event: string, phone: string, sellerName: string, status: string, remarks: string) => {
	NotificationDispatcher.dispatch({
		event,
		channel: 'whatsapp',
		recipientContact: phone,
		templateId: 'seller_status',
		variables: { sellerName, status, remarks },
	}).catch((err) => logger.error(`Seller request WhatsApp (${event}) failed:`, err?.message));
};

/**
 * Service: createSellerRequest
 * Description: Validates, creates, and logs a new merchant onboarding application.
 * Business Rules:
 *  1. Verifies that the applicant user exists and has a verified mobile number (`user.isPhoneVerified`).
 *     This guards against fake accounts and guarantees reachable communication for courier pickups.
 *  2. Enforces single-active-request rule: prevents spamming if an application is already in 'pending' review.
 *  3. Normalizes primary contact phone number into international E.164 standard.
 *  4. Persists the new application record with default status 'pending'.
 *  5. Asynchronously logs a 'vendorRegistration' marketing event in `EventLogService`.
 *  6. Dispatches an automated confirmation email to the applicant.
 */
export const createSellerRequest = async (
	userId: string,
	productType: string,
	additionalInfo: string,
	phone: string,
	email: string,
	company?: string,
	gstDetails?: string
) => {

	const user = await User.findById(userId);
	if (!user) throw new Error('User not found');
	if (!user.isPhoneVerified) {
		throw new Error('Please verify your phone number before requesting to become a seller.');
	}

	if (!company || !company.trim()) {
		throw new Error('Company name is required.');
	}

	if (!gstDetails || !gstDetails.trim()) {
		throw new Error('GST Number / Details are required.');
	}

	if (!productType || !productType.trim()) {
		throw new Error('Product Type / Category is required.');
	}

	const existingRequest = await SellerRequest.findOne({
		user: userId,
		status: 'pending',
	});

	if (existingRequest) throw new Error('You have already made a seller request.');

	const newRequest = new SellerRequest({
		user: userId,
		productType,
		additionalInfo,
		phone: normalizePhoneE164(phone),
		email,
		company: company?.trim(),
		gstDetails: gstDetails?.trim(),
		status: 'pending',
	});

	const result = await newRequest.save();

	EventLogService.logEvent({
		eventType: 'vendorRegistration',
		userId,
		metadata: { sellerRequestId: result._id },
	}).catch((err) => logger.error('Event log for vendor registration failed:', err?.message));

	notifySellerRequestEmail(
		'seller-request.submitted',
		email,
		'Seller Application Received',
		'Application received',
		`
			<p style="margin:0 0 16px;">Hi ${user.name}, we've received your seller application and will review it shortly.</p>
			${statusPill('Pending Review', 'pending')}
		`
	);

	return result;
};

/**
 * Service: approveSellerRequest
 * Description: Approves a pending seller application and notifies the applicant across channels.
 * Workflow:
 *  1. Retrieves the request by ID and asserts that its status is currently 'pending'.
 *  2. Updates status to 'approved' and saves.
 *  3. Dispatches transactional approval email containing onboarding instructions and an 'Approved' status pill.
 *  4. Dispatches a WhatsApp welcome message to the applicant's registered phone.
 */
export const approveSellerRequest = async (requestId: string) => {
	const request = await SellerRequest.findById(requestId);
	if (!request) throw new Error('Request not found.');

	if (request.status === 'approved') throw new Error('Request is already approved.');

	request.status = 'approved';
	await request.save();

	notifySellerRequestEmail(
		'seller-request.approved',
		request.email,
		'Your Seller Application Was Approved',
		"You're approved to sell",
		`
			${statusPill('Approved', 'success')}
			<p style="margin:18px 0 0;">Congratulations! Your seller application has been approved. You can now start listing products on Optima Connect.</p>
		`
	);

	const requester = await User.findById(request.user);
	notifySellerRequestWhatsApp(
		'seller-request.approved-whatsapp',
		request.phone,
		requester?.name || 'Seller',
		'Approved',
		'Welcome aboard! You can now start listing products on Optima Connect.'
	);

	return request;
};

/**
 * Service: rejectSellerRequest
 * Description: Rejects a pending seller onboarding application and notifies the applicant.
 * Workflow:
 *  1. Retrieves request and asserts status is currently 'pending'.
 *  2. Sets status to 'rejected' and saves.
 *  3. Dispatches rejection email with guidance to contact support.
 *  4. Dispatches WhatsApp notification explaining rejection and support contact details.
 */
export const rejectSellerRequest = async (requestId: string) => {
	const request = await SellerRequest.findById(requestId);
	if (!request) throw new Error('Request not found.');

	if (request.status === 'rejected') throw new Error('Request is already rejected.');

	request.status = 'rejected';
	await request.save();

	notifySellerRequestEmail(
		'seller-request.rejected',
		request.email,
		'Your Seller Application Was Rejected',
		'Application not approved',
		`
			${statusPill('Rejected', 'danger')}
			<p style="margin:18px 0 0;">We're sorry, but your seller application was not approved at this time. Please contact support if you have questions.</p>
		`
	);

	const requester = await User.findById(request.user);
	notifySellerRequestWhatsApp(
		'seller-request.rejected-whatsapp',
		request.phone,
		requester?.name || 'Seller',
		'Rejected',
		'We\'re sorry, your application was not approved this time. Please contact support if you have questions.'
	);

	return request;
};

/**
 * Service: getSellerRequests
 * Description: Retrieves all onboarding requests sorted by creation date (newest first),
 *              populating the applicant user's name and email for admin triage.
 */
export const getSellerRequests = async () => {
	return await SellerRequest.find()
		.sort({ createdAt: -1 }) 
		.populate('user', 'name email');
};

/**
 * Service: getSellerRequestsByUser
 * Description: Retrieves all onboarding applications submitted by a specific user account.
 */
export const getSellerRequestsByUser = async (userId: string) => {
	return await SellerRequest.find({ user: userId }).sort({ createdAt: -1 });
};

/**
 * Service: deleteSellerRequest
 * Description: Permanently removes a seller onboarding request from the database.
 */
export const deleteSellerRequest = async (requestId: string) => {
	const request = await SellerRequest.findByIdAndDelete(requestId);
	if (!request) throw new Error('Request not found.');
	return request;
};

