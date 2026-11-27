import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { QuotationService } from './quotation.service';

const createQuotation = catchAsync(async (req: Request, res: Response) => {
  const adminUserId = (req as unknown as { user?: { _id?: string } }).user?._id;
  const result = await QuotationService.createQuotation(req.body, adminUserId);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Quotation created successfully',
    data: result,
  });
});

const getAllQuotations = catchAsync(async (req: Request, res: Response) => {
  const result = await QuotationService.getAllQuotations(req.query);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Quotations retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const getQuotationById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await QuotationService.getQuotationById(id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Quotation retrieved successfully',
    data: result,
  });
});

const getQuotationByPublicToken = catchAsync(async (req: Request, res: Response) => {
  const { token } = req.params;
  const result = await QuotationService.getQuotationByPublicToken(token);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Quotation retrieved successfully',
    data: result,
  });
});

const updateQuotation = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await QuotationService.updateQuotation(id, req.body);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Quotation updated successfully',
    data: result,
  });
});

const updateQuotationStatus = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { status, note } = req.body;
  const result = await QuotationService.updateQuotationStatus(id, status, note);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `Quotation status updated to ${status}`,
    data: result,
  });
});

const deleteQuotation = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await QuotationService.deleteQuotation(id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Quotation deleted successfully',
    data: result,
  });
});

const getQuotationStats = catchAsync(async (req: Request, res: Response) => {
  const result = await QuotationService.getQuotationStats();

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Quotation statistics retrieved successfully',
    data: result,
  });
});

export const QuotationController = {
  createQuotation,
  getAllQuotations,
  getQuotationById,
  getQuotationByPublicToken,
  updateQuotation,
  updateQuotationStatus,
  deleteQuotation,
  getQuotationStats,
};
