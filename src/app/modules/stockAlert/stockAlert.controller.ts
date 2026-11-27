import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import AppError from '../../errors/AppError';
import { StockAlertService } from './stockAlert.service';

/**
 * Handle public customer requests to be alerted when an out-of-stock product is restocked.
 *
 * Endpoint: POST /api/product/stock-alert (mounted via ProductRoutes)
 * Access: Public (no authentication required)
 *
 * Validates required fields (`productId` and `email`), invokes the service layer
 * with idempotency handling, and returns HTTP 200 with confirmation message.
 *
 * @param req Express Request containing `productId` and `email` in the body
 * @param res Express Response with 200 OK and alert confirmation data
 */
const createStockAlert = catchAsync(async (req: Request, res: Response) => {
	const { productId, email } = req.body;
	if (!productId || !email) {
		throw new AppError(httpStatus.BAD_REQUEST, 'productId and email are required');
	}

	const alert = await StockAlertService.createStockAlert(productId, email);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'You will be notified when this item is back in stock',
		data: alert,
	});
});

export const StockAlertController = { createStockAlert };
