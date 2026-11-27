import { Request, Response, NextFunction } from 'express';
import { validateGSTIN, STATE_CODES } from '../modules/gst/gst.utils';
import sendResponse from '../utils/sendResponse';

export const validateCheckoutData = (req: Request, res: Response, next: NextFunction) => {
  const { shippingDetails } = req.body;

  if (shippingDetails?.gstin && !validateGSTIN(shippingDetails.gstin)) {
    return sendResponse(res, {
      statusCode: 400,
      success: false,
      message: 'Invalid GSTIN format',
      data: null
    });
  }

  next();
};

export const validateAmountCalculation = (req: Request, res: Response, next: NextFunction) => {
  const { originalAmount, totalAmount, discount } = req.body;

  if (originalAmount && totalAmount && originalAmount > totalAmount) {
    const calculatedDiscount = originalAmount - totalAmount;

    if (discount !== undefined && Math.abs(discount - calculatedDiscount) > 1) {
      return sendResponse(res, {
        statusCode: 400,
        success: false,
        message: `Discount mismatch: expected ${calculatedDiscount}, got ${discount}`,
        data: null
      });
    }
  }

  next();
};

export const validateGSTData = (req: Request, res: Response, next: NextFunction) => {
  const { sellerGSTIN, buyerGSTIN, sellerState, buyerState } = req.body;

  if (sellerGSTIN && !validateGSTIN(sellerGSTIN)) {
    return sendResponse(res, {
      statusCode: 400,
      success: false,
      message: 'Invalid seller GSTIN format',
      data: null
    });
  }

  if (buyerGSTIN && !validateGSTIN(buyerGSTIN)) {
    return sendResponse(res, {
      statusCode: 400,
      success: false,
      message: 'Invalid buyer GSTIN format',
      data: null
    });
  }

  if (sellerState && !STATE_CODES[sellerState as keyof typeof STATE_CODES]) {
    return sendResponse(res, {
      statusCode: 400,
      success: false,
      message: 'Invalid seller state code',
      data: null
    });
  }

  if (buyerState && !STATE_CODES[buyerState as keyof typeof STATE_CODES]) {
    return sendResponse(res, {
      statusCode: 400,
      success: false,
      message: 'Invalid buyer state code',
      data: null
    });
  }

  next();
};