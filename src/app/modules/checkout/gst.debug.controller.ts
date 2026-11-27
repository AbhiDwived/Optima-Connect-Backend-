import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { GSTServices } from '../tax/gst.service';

/**
 * Controller: Tests and verifies Indian GST calculation math with custom inputs.
 * 
 * Purpose:
 * - Allows admins to provide test subtotal, buyer state, seller state, and GST slab.
 * - Returns the calculated CGST/SGST (intrastate) or IGST (interstate) breakdown
 *   with an explanation to confirm tax engine accuracy.
 */
const testGSTCalculation = catchAsync(async (req: Request, res: Response) => {
  const { subtotal = 1000, buyerState = 'UP', sellerState = 'UP', gstRate = 18 } = req.body;

  const result = await GSTServices.calculateGST(subtotal, buyerState, sellerState, gstRate);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'GST calculation test completed',
    data: {
      input: { subtotal, buyerState, sellerState, gstRate },
      result,
      explanation: {
        isIntrastate: buyerState === sellerState,
        expectedTax: buyerState === sellerState ? 
          `CGST: ${(subtotal * gstRate / 200).toFixed(2)} + SGST: ${(subtotal * gstRate / 200).toFixed(2)} = ${(subtotal * gstRate / 100).toFixed(2)}` :
          `IGST: ${(subtotal * gstRate / 100).toFixed(2)}`
      }
    }
  });
});

export const GSTDebugController = {
  testGSTCalculation
};