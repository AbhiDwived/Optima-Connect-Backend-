import express from 'express';
import { InquiryController } from './inquiry.controller';
import { auth } from '../../middlewares/auth';
import { USER_ROLE } from '../user/user.constants';

const router = express.Router();

/**
 * POST /
 * Allowed roles: Public (anyone).
 * Action: Submits a new product inquiry or bulk quotation request.
 * Automatically ingests marketing leads and notifies administrators and buyers.
 */
router.post('/', InquiryController.createInquiry);

/**
 * GET /
 * Allowed roles: Admin only ('admin').
 * Action: Retrieves all inquiries sorted newest first for administrator review.
 */
router.get(
  '/',
  auth(USER_ROLE.admin),
  InquiryController.getAllInquiries
);

/**
 * PATCH /:id/status
 * Allowed roles: Admin only ('admin').
 * Action: Updates the operational status ('pending', 'contacted', 'resolved') of an inquiry
 * and triggers a status notification email to the customer.
 */
router.patch(
  '/:id/status',
  auth(USER_ROLE.admin),
  InquiryController.updateInquiryStatus
);

/**
 * DELETE /:id
 * Allowed roles: Admin only ('admin').
 * Action: Removes an inquiry record from the system.
 */
router.delete(
  '/:id',
  auth(USER_ROLE.admin),
  InquiryController.deleteInquiry
);

/**
 * GET /user/:email
 * Allowed roles: Authenticated users ('user', 'seller', 'admin').
 * Action: Retrieves all inquiries submitted by a specific email address.
 * Non-admins can only access inquiries associated with their own email.
 */
router.get(
  '/user/:email',
  auth(USER_ROLE.user, USER_ROLE.seller, USER_ROLE.admin),
  InquiryController.getUserInquiries
);

export const InquiryRoutes = router;