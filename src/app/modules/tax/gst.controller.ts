import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import httpStatus from "http-status";
import { GSTServices } from "./gst.service";
import { generateMonthlyTaxReport } from "../../cron/monthlyTaxReport";
import { seedGSTRates } from "./gst.seed";

/**
 * Calculate Indian GST breakdown for an order or item subtotal.
 * Compares buyer and seller state locations to determine intra-state (CGST + SGST) vs inter-state (IGST) taxation.
 *
 * @param req Express Request with body containing subtotal, buyerState, sellerState, and optional gstRate
 * @param res Express Response returning TGSTCalculation breakdown
 */
const calculateGST = catchAsync(async (req: Request, res: Response) => {
  const { subtotal, buyerState, sellerState, gstRate = 18 } = req.body;

  if (typeof subtotal !== "number" || isNaN(subtotal) || subtotal <= 0) {
    return sendResponse(res, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: "Subtotal must be a valid positive number greater than 0",
      data: null,
    });
  }

  if (!buyerState || typeof buyerState !== "string" || !buyerState.trim() ||
      !sellerState || typeof sellerState !== "string" || !sellerState.trim()) {
    return sendResponse(res, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: "Buyer state and seller state are required strings",
      data: null,
    });
  }

  const numericGstRate = Number(gstRate);
  if (isNaN(numericGstRate) || numericGstRate < 0 || numericGstRate > 100) {
    return sendResponse(res, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: "GST rate must be a number between 0 and 100",
      data: null,
    });
  }

  const result = await GSTServices.calculateGST(subtotal, buyerState.trim(), sellerState.trim(), numericGstRate);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "GST calculated successfully",
    data: result,
  });
});

/**
 * Retrieve monthly tax report aggregated by regional jurisdiction.
 * If caller is a seller, restricts results to their own store orders via `reqUser.email`.
 * If caller is an admin, allows platform-wide review or filtering by a specific merchant.
 *
 * @param req Express Request with query params month, year, and sellerId
 * @param res Express Response returning aggregated monthly tax report
 */
const getMonthlyReport = catchAsync(async (req: Request, res: Response) => {
  const { month, year } = req.query;
  const reqUser = req.user;

  const sellerId = reqUser?.role === 'seller' ? reqUser.email : (req.query.sellerId as string | undefined);

  let parsedMonth: number | undefined = undefined;
  let parsedYear: number | undefined = undefined;

  if (month !== undefined && month !== "") {
    const m = Number(month);
    if (!Number.isInteger(m) || m < 1 || m > 12) {
      return sendResponse(res, {
        statusCode: httpStatus.BAD_REQUEST,
        success: false,
        message: "Invalid month: must be an integer between 1 and 12",
        data: null,
      });
    }
    parsedMonth = m;
  }

  if (year !== undefined && year !== "") {
    const y = Number(year);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) {
      return sendResponse(res, {
        statusCode: httpStatus.BAD_REQUEST,
        success: false,
        message: "Invalid year: must be a valid 4-digit year between 2000 and 2100",
        data: null,
      });
    }
    parsedYear = y;
  }

  const result = await GSTServices.getMonthlyTaxReport(
    sellerId,
    parsedMonth,
    parsedYear
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Monthly tax report retrieved successfully",
    data: result,
  });
});

/**
 * Export statutory tax invoices to a CSV spreadsheet file for offline tax filing (GSTR-1).
 * Enforces seller tenancy isolation when called by a merchant.
 *
 * @param req Express Request with query params startDate, endDate, sellerId
 * @param res Express Response returning relative path to generated CSV file
 */
const exportTaxCSV = catchAsync(async (req: Request, res: Response) => {
  const { startDate, endDate } = req.query;
  const reqUser = req.user;
  const sellerId = reqUser?.role === 'seller' ? reqUser.email : (req.query.sellerId as string | undefined);

  const start = startDate ? new Date(startDate as string) : undefined;
  const end = endDate ? new Date(endDate as string) : undefined;

  const csvPath = await GSTServices.exportTaxCSV(sellerId, start, end);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Tax report exported successfully",
    data: { csvPath },
  });
});

/**
 * Manually trigger the scheduled monthly tax report generation cron job for a given month and year.
 * Restricted strictly to platform administrators.
 *
 * @param req Express Request with body containing month and year
 * @param res Express Response returning execution outcome
 */
const generateManualReport = catchAsync(async (req: Request, res: Response) => {
  const { month, year } = req.body;

  const m = Number(month);
  const y = Number(year);

  if (!Number.isInteger(m) || m < 1 || m > 12) {
    return sendResponse(res, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: "Invalid month: must be an integer between 1 and 12",
      data: null,
    });
  }

  if (!Number.isInteger(y) || y < 2000 || y > 2100) {
    return sendResponse(res, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: "Invalid year: must be a valid 4-digit year between 2000 and 2100",
      data: null,
    });
  }

  const result = await generateMonthlyTaxReport(m, y);

  sendResponse(res, {
    statusCode: result.success ? httpStatus.OK : httpStatus.INTERNAL_SERVER_ERROR,
    success: result.success,
    message: result.success ? "Tax report generated successfully" : "Failed to generate tax report",
    data: result.success ? result : { error: result.error },
  });
});

/**
 * Seed or update statutory GST rates across all Indian states and union territories.
 * Restricted strictly to platform administrators.
 *
 * @param req Express Request
 * @param res Express Response confirming bulk write outcome
 */
const seedGSTData = catchAsync(async (req: Request, res: Response) => {
  const result = await seedGSTRates();

  sendResponse(res, {
    statusCode: result.success ? httpStatus.OK : httpStatus.INTERNAL_SERVER_ERROR,
    success: result.success,
    message: result.success ? "GST rates seeded successfully" : "Failed to seed GST rates",
    data: result,
  });
});

/**
 * Retrieve comprehensive, itemized GST tax breakdown for a specific order.
 * Calculates per-item taxable values, CGST, SGST, IGST, delivery GST, and discounts.
 * Accessible to the buyer who placed the order, the merchant(s), and administrators.
 *
 * @param req Express Request with param `orderId`
 * @param res Express Response returning detailed order tax audit breakdown
 */
const getTaxBreakdown = catchAsync(async (req: Request, res: Response) => {
  const { orderId } = req.params;

  if (!orderId) {
    return sendResponse(res, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: "Order ID is required",
      data: null,
    });
  }

  const breakdown = await GSTServices.getOrderTaxBreakdown(orderId);

  if (!breakdown) {
    return sendResponse(res, {
      statusCode: httpStatus.NOT_FOUND,
      success: false,
      message: "Order not found",
      data: null,
    });
  }

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Tax breakdown retrieved successfully",
    data: breakdown,
  });
});

export const GSTController = {
  calculateGST,
  getMonthlyReport,
  exportTaxCSV,
  generateManualReport,
  seedGSTData,
  getTaxBreakdown,
};