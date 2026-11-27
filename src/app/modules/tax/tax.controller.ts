import mongoose from "mongoose";
import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import AppError from "../../errors/AppError";
import { TaxServices } from "./tax.service";
import { TaxRegion } from "./tax.model";
import Checkout from "../checkout/checkout.model";
import { assertCanAccessOrder } from "../checkout/checkout.controller";
import { InvoiceOrderData } from "./invoice.types";

/**
 * Calculate applicable taxes for a subtotal based on a regional tax code.
 *
 * @param req Express Request with body containing subtotal and regionCode
 * @param res Express Response returning TTaxCalculation breakdown
 */
const calculateTax = catchAsync(async (req, res) => {
	const { subtotal, regionCode } = req.body;
	const result = await TaxServices.calculateTax(subtotal, regionCode);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Tax calculated successfully",
		data: result
	});
});

/**
 * Generate a commercial PDF tax invoice for an order.
 * Restricted to authenticated sellers and administrators.
 * SEC-01: Verifies caller ownership via assertCanAccessOrder and derives invoice details
 * exclusively from the stored database record (never trusting client parameters).
 *
 * @param req Express Request with body containing { orderId }
 * @param res Express Response returning relative pdfPath
 */
const generateInvoice = catchAsync(async (req, res) => {
	const { orderId } = req.body || {};

	if (!orderId || typeof orderId !== "string" || !mongoose.isValidObjectId(orderId)) {
		throw new AppError(httpStatus.BAD_REQUEST, "A valid orderId is required to generate an invoice");
	}

	const order = await Checkout.findById(orderId).lean();
	if (!order) {
		throw new AppError(httpStatus.NOT_FOUND, "Order not found");
	}

	// Verify order ownership: caller must be admin, buyer, or involved seller
	assertCanAccessOrder(order as any, req.user);

	if (order.status && (order.status.toLowerCase() === "canceled" || order.status.toLowerCase() === "cancelled")) {
		throw new AppError(httpStatus.BAD_REQUEST, "Tax invoice cannot be generated for a canceled order");
	}

	if (!order.items || !Array.isArray(order.items) || order.items.length === 0) {
		throw new AppError(httpStatus.BAD_REQUEST, "Cannot generate invoice for order with no items");
	}

	// Build verified invoice data strictly from server-stored order record
	const firstItem = (order.items && order.items[0]) as any;
	const orderRecord = order as any;
	const orderData: InvoiceOrderData = {
		orderId: String(order._id),
		invoiceNumber: order.invoiceNumber,
		sellerId: String(firstItem?.sellerId || req.user?._id || ""),
		buyerId: String(order.userId || ""),
		orderDate: order.orderDate ? new Date(order.orderDate) : new Date(),
		invoiceDate: new Date(),
		status: order.status,
		items: (order.items || []).map((it: any) => ({
			productId: String(it.productId),
			name: it.name || "Product",
			quantity: it.quantity || 1,
			price: it.finalPrice ?? it.price ?? 0,
			taxAmount: it.taxAmount || 0,
			taxRate: it.taxRate || 0,
			total: it.total || ((it.finalPrice ?? it.price ?? 0) * (it.quantity || 1)),
			sellerEmail: it.sellerEmail
		})),
		subtotal: orderRecord.subtotal || order.totalAmount || 0,
		totalTax: orderRecord.taxAmount || 0,
		grandTotal: orderRecord.grandTotal || order.totalAmount || 0,
		taxRegion: order.shippingDetails?.state || "UP"
	};

	const pdfPath = await TaxServices.generateInvoice(orderData);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Invoice generated successfully",
		data: { pdfPath }
	});
});

/**
 * Retrieve tax reports aggregated by tax region within an optional date range.
 * If caller is a seller, restricts results to their own merchant items via `reqUser.email`.
 * If caller is an admin, allows querying platform-wide or filtering by specific sellerId.
 *
 * @param req Express Request with query params startDate, endDate, sellerId
 * @param res Express Response returning aggregate tax report array
 */
const getTaxReports = catchAsync(async (req, res) => {
	const { startDate, endDate } = req.query;
	const reqUser = req.user;

	const sellerId = reqUser?.role === 'seller' ? reqUser.email : (req.query.sellerId as string | undefined);
	const reports = await TaxServices.getTaxReports(
		sellerId,
		startDate ? new Date(startDate as string) : undefined,
		endDate ? new Date(endDate as string) : undefined
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Tax reports retrieved successfully",
		data: reports
	});
});

/**
 * Register a new regional tax profile.
 * Restricted strictly to platform administrators.
 *
 * @param req Express Request with body containing regionName, regionCode, taxRate, taxType, etc.
 * @param res Express Response returning HTTP 201 with created TaxRegion document
 */
const createTaxRegion = catchAsync(async (req, res) => {
	const region = await TaxRegion.create(req.body);

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message: "Tax region created successfully",
		data: region
	});
});

/**
 * Retrieve all currently active tax regions.
 * Publicly accessible to populate checkout tax jurisdiction dropdowns and rate tables.
 *
 * @param req Express Request
 * @param res Express Response returning array of active TaxRegion documents
 */
const getTaxRegions = catchAsync(async (req, res) => {
	const regions = await TaxRegion.find({ isActive: true });

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Tax regions retrieved successfully",
		data: regions
	});
});

export const TaxControllers = {
	calculateTax,
	generateInvoice,
	getTaxReports,
	createTaxRegion,
	getTaxRegions
};