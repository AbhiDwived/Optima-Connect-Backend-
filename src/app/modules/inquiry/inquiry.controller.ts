import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { InquiryService } from './inquiry.service';

/**
 * Handles submission of a new customer inquiry or bulk RFQ.
 * Public endpoint; returns HTTP 201 on successful inquiry creation.
 */
const createInquiry = catchAsync(async (req: Request, res: Response) => {
  const sessionId = req.body?.sessionId || req.cookies?.ig_sid;
  const result = await InquiryService.createInquiry({
    ...req.body,
    ...(sessionId && { sessionId }),
  });

  if (sessionId && result) {
    try {
      const { EventLog } = await import('../marketing/eventLog/eventLog.model');
      await EventLog.updateMany(
        { sessionId },
        {
          $set: {
            'metadata.phone': result.phone,
            'metadata.userPhone': result.phone,
            'metadata.email': result.email,
            'metadata.userEmail': result.email,
            'metadata.name': result.name,
            'metadata.userName': result.name,
          },
        }
      ).catch(() => {});
    } catch {}
  }
  
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Inquiry submitted successfully',
    data: result,
  });
});

/**
 * Retrieves all submitted inquiries across the marketplace.
 * Restricted to administrators; returns HTTP 200.
 */
const getAllInquiries = catchAsync(async (req: Request, res: Response) => {
  const result = await InquiryService.getAllInquiries();
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Inquiries retrieved successfully',
    data: result,
  });
});

/**
 * Updates the processing status ('pending', 'contacted', 'resolved') of an inquiry.
 * Restricted to administrators; triggers status update notification to the customer.
 */
const updateInquiryStatus = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { status } = req.body;
  
  const result = await InquiryService.updateInquiryStatus(id, status);
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Inquiry status updated successfully',
    data: result,
  });
});

/**
 * Retrieves all inquiries associated with a specific customer email.
 * Enforces strict user authorization: non-admins cannot query inquiries of other users.
 */
const getUserInquiries = catchAsync(async (req: Request, res: Response) => {
  const { email } = req.params;

  if (req.user.role !== 'admin' && req.user.email !== email) {
    return sendResponse(res, {
      statusCode: 403,
      success: false,
      message: 'You are not authorized to view these inquiries',
      data: null,
    });
  }

  const result = await InquiryService.getUserInquiries(email);
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User inquiries retrieved successfully',
    data: result,
  });
});

/**
 * Deletes an inquiry record by ID.
 * Restricted to administrators; returns HTTP 200.
 */
const deleteInquiry = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await InquiryService.deleteInquiry(id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Inquiry deleted successfully',
    data: result,
  });
});

export const InquiryController = {
  createInquiry,
  getAllInquiries,
  updateInquiryStatus,
  getUserInquiries,
  deleteInquiry,
};