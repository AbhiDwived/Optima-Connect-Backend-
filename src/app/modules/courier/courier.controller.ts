
import { Request, Response } from "express";
import httpStatus from "http-status";
import * as CourierService from "./courier.service";
import { CheckoutService } from "../checkout/checkout.service";
import { Seller } from "../seller/seller.model";
import { calculateDeliveryTime, checkCourierServiceability, generateLabelAndManifest, generateManifest } from "../shiprocket/shiprocket.service";
import { assertCanAccessOrder } from "../checkout/checkout.controller";
import Fulfillment from "../fulfillment/fulfillment.model";
import Shipment from "../fulfillment/shipment.model";
import AppError from "../../errors/AppError";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import logger from '../../utils/logger';

/** Error shape inspected by the courier handlers when mapping failures to HTTP statuses. */
type HttpError = { statusCode?: unknown; message: string; stack?: string };

/** Courier company entry from the Shiprocket serviceability response (fields we read). */
interface ServiceableCourierCompany {
	courier_company_id: number;
	courier_name: string;
	rate: number;
	etd: string;
	is_surface?: unknown;
	cod?: unknown;
}

/** Courier choice returned to the seller UI. */
interface CourierOption {
	id: number;
	courierName: string;
	rate: number;
	estimatedDays: string;
	isSurface: boolean;
	cod: boolean;
	recommended: boolean;
}

/**
 * Handles incoming courier dispatch requests from sellers or admins.
 * Validates shipping address and contact fields, ensures caller owns items on the order,
 * delegates booking and AWB assignment to the logistics service, and returns appropriate
 * HTTP status codes for concurrency conflicts (409), unserviceable pin codes (422), or invalid payloads (400).
 */
export const requestCourier = async (req: Request, res: Response) => {
	try {
		logger.info('📦 Received courier request:', JSON.stringify(req.body, null, 2));

		const { orderId, customer, seller, orderItems, codAmount } = req.body;

		if (!orderId || !customer || !seller || !orderItems || codAmount === undefined || codAmount === null) {
			logger.error('❌ Missing required fields:', {
				orderId: !!orderId,
				customer: !!customer,
				seller: !!seller,
				orderItems: !!orderItems,
				codAmount: codAmount !== undefined && codAmount !== null,
			});
			return res.status(400).json({ 
				success: false, 
				message: "Missing required fields: orderId, customer, seller, orderItems, codAmount" 
			});
		}

		if (!Array.isArray(orderItems) || orderItems.length === 0) {
			logger.error('❌ Invalid orderItems:', orderItems);
			return res.status(400).json({ 
				success: false, 
				message: "orderItems must be a non-empty array" 
			});
		}

		const requiredCustomerFields = ['fullName', 'phone', 'email', 'address', 'city', 'pincode'];
		const missingCustomerFields = requiredCustomerFields.filter(field => !customer[field]);
		if (missingCustomerFields.length > 0) {
			logger.error('❌ Missing customer fields:', missingCustomerFields);
			return res.status(400).json({
				success: false,
				message: `Missing customer fields: ${missingCustomerFields.join(', ')}`
			});
		}

		const requiredSellerFields = ['name', 'email', 'phone', 'address', 'city', 'state', 'pincode'];
		const missingSellerFields = requiredSellerFields.filter(field => !seller[field]);
		if (missingSellerFields.length > 0) {
			logger.error('❌ Missing seller fields:', missingSellerFields);
			return res.status(400).json({
				success: false,
				message: `Missing seller fields: ${missingSellerFields.join(', ')}`
			});
		}

		const order = await CheckoutService.findOrderDocument(orderId);
		assertCanAccessOrder(order, req.user);

		const orderSellerEmails = (order?.items || []).map((item) => item.sellerEmail).filter(Boolean);
		const effectiveSellerEmail = req.user?.role === 'admin' ? seller.email : req.user?.email;
		if (!effectiveSellerEmail || !orderSellerEmails.includes(effectiveSellerEmail)) {
			return res.status(403).json({
				success: false,
				message: "You do not have a fulfillment to ship on this order",
			});
		}

		logger.info('✅ Validation passed, creating courier request...');
		const { courier, trackingLinked } = await CourierService.createCourierRequest(req.body, effectiveSellerEmail);

		logger.info('✅ Courier request created successfully');
		res.status(201).json({
			success: true,
			message: trackingLinked
				? "Courier requested successfully"
				: "Courier request sent, but tracking details haven't come back from Shiprocket yet. Our team has been notified — check back shortly.",
			data: courier,
			trackingLinked,
		});
	} catch (caught: unknown) {
		const error = caught as HttpError;
		logger.error('❌ Courier request error:', error);

		let statusCode = typeof error.statusCode === 'number' ? error.statusCode : 500;
		if (statusCode === 500) {
			if (
				error.message.includes('already exists') ||
				error.message.includes('duplicate') ||
				error.message.includes('already being processed') ||
				error.message.includes('CREATE_UNKNOWN')
			) {
				statusCode = 409; 
			} else if (error.message.includes('required') || error.message.includes('Missing')) {
				statusCode = 400; 
			} else if (error.message.includes('No courier is currently serviceable')) {
				statusCode = 422; 
			} else if (error.message.includes('not found')) {
				statusCode = 404; 
			}
		}

		res.status(statusCode).json({ 
			success: false, 
			message: error.message || "Failed to create courier request",
			error: process.env.NODE_ENV === 'development' ? error.stack : undefined
		});
	}
};

/**
 * Retrieves saved courier booking information for a specific order.
 * Verifies caller authorization so customers can only view their own orders
 * while sellers and admins can access relevant shipments.
 */
export const getCourier = async (req: Request, res: Response) => {
	try {
		const order = await CheckoutService.findOrderDocument(req.params.orderId);
		assertCanAccessOrder(order, req.user);

		const result = await CourierService.getCourierByOrder(req.params.orderId);
		if (!result) {
			return res.status(404).json({ message: "Courier not found for this order" });
		}
		res.status(200).json({ data: result });
	} catch (caught: unknown) {
		const error = caught as HttpError;
		const statusCode = typeof error?.statusCode === 'number' ? error.statusCode : 500;
		res.status(statusCode).json({ message: error?.message || "Failed to fetch courier data" });
	}
};

/**
 * Extracts a 6-digit Indian postal pincode from a freeform address string.
 * Used as a fallback when a discrete pincode field is missing.
 */
const extractPincode = (address?: string): string | null => {
	if (!address) return null;
	const match = address.match(/\b\d{6}\b/);
	return match ? match[0] : null;
};

/**
 * Evaluates courier delivery serviceability between seller pickup postal code and customer destination.
 * Computes parcel weight, queries Shiprocket rate cards, sorts partners by lowest cost,
 * and highlights recommended courier options.
 */
export const getServiceability = async (req: Request, res: Response) => {
	try {
		const order = await CheckoutService.findOrderDocument(req.params.orderId);
		assertCanAccessOrder(order, req.user);
		if (!order) return; 

		const deliveryPostcode =
			order.shippingDetails?.pincode ||
			extractPincode(order.shippingDetails?.address);

		if (!deliveryPostcode) {
			return res.status(400).json({ success: false, message: "Customer pincode not found for this order" });
		}

		const orderSellerEmails = (order.items || []).map((item) => item.sellerEmail).filter(Boolean);
		const requestedSellerEmail = req.user?.role === 'admin' ? (req.query.sellerEmail as string | undefined) : req.user?.email;
		const sellerEmail =
			requestedSellerEmail && orderSellerEmails.includes(requestedSellerEmail)
				? requestedSellerEmail
				: order.items?.[0]?.sellerEmail;

		const sellerItems = (order.items || []).filter((item) => item.sellerEmail === sellerEmail);
		const seller = sellerEmail ? await Seller.findOne({ userEmail: sellerEmail }) : null;
		const pickupPostcode =
			seller?.brand?.address?.postalCode ||
			process.env.SHIPROCKET_PICKUP_PINCODE ||
			null;

		if (!pickupPostcode) {
			return res.status(400).json({ success: false, message: "Seller pickup pincode not found" });
		}

		const estimatedWeight = sellerItems.reduce((sum: number, item) => sum + (item.quantity || 1) * 0.5, 0) || 0.5;

		const requestedWeight = parseFloat(req.query.weight as string);
		const totalWeight = Number.isFinite(requestedWeight) && requestedWeight > 0 ? requestedWeight : estimatedWeight;

		let couriers: CourierOption[] = [];
		try {
			const serviceability = await checkCourierServiceability({
				pickup_postcode: pickupPostcode,
				delivery_postcode: deliveryPostcode,
				weight: totalWeight,
				cod: order.paymentMethod === "cod",
			});
			const serviceabilityData = serviceability?.data || serviceability || {};
			const available = serviceabilityData.available_courier_companies || [];

			const recommendedId = serviceabilityData.recommended_courier_company_id;
			couriers = available
				.map((c: ServiceableCourierCompany): CourierOption => ({
					id: c.courier_company_id,
					courierName: c.courier_name,
					rate: c.rate,
					estimatedDays: c.etd,
					isSurface: Boolean(c.is_surface),
					cod: Boolean(c.cod),
					recommended: recommendedId != null && c.courier_company_id === recommendedId,
				}))
				.sort((a: CourierOption, b: CourierOption) => a.rate - b.rate);
		} catch (serviceabilityError) {
			logger.error("❌ Failed to fetch full courier list, falling back to single-rate estimate:", serviceabilityError);
		}

		if (couriers.length === 0) {
			const rateResult = await calculateDeliveryTime({
				pickup_postcode: pickupPostcode,
				delivery_postcode: deliveryPostcode,
				weight: totalWeight,
				cod: order.paymentMethod === "cod",
			});
			couriers = [
				{
					id: 0,
					courierName: rateResult.courierName || "Standard Delivery",
					rate: rateResult.rate ?? 0,
					estimatedDays: rateResult.estimatedDays,
					isSurface: true,
					cod: order.paymentMethod === "cod",
					recommended: true,
				},
			];
		}

		res.status(200).json({
			success: true,
			data: {
				weight: totalWeight,
				couriers,

				courierName: couriers[0].courierName,
				rate: couriers[0].rate,
				estimatedDays: couriers[0].estimatedDays,
			},
		});
	} catch (caught: unknown) {
		const error = caught as HttpError;
		logger.error("❌ Serviceability check failed:", error);
		const statusCode = typeof error?.statusCode === 'number' ? error.statusCode : 500;
		res.status(statusCode).json({ success: false, message: error?.message || "Failed to fetch serviceability" });
	}
};

/**
 * Retrieves the fulfillment record and active shipment status for a specific seller on an order.
 * Enforces vendor isolation so sellers can only inspect fulfillment records for their own items.
 */
export const getFulfillmentForOrder = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;

	const order = await CheckoutService.findOrderDocument(orderId);
	assertCanAccessOrder(order, req.user);
	if (!order) return; 

	const orderSellerEmails = (order.items || []).map((item) => item.sellerEmail).filter(Boolean);
	const sellerEmail = req.user?.role === "admin" ? (req.query.sellerEmail as string | undefined) : req.user?.email;
	if (!sellerEmail || !orderSellerEmails.includes(sellerEmail)) {
		throw new AppError(httpStatus.FORBIDDEN, "You do not have a fulfillment on this order");
	}

	const { findOrCreateFulfillmentForSeller } = await import("../fulfillment/fulfillment.service");
	const fulfillment = await findOrCreateFulfillmentForSeller(orderId, sellerEmail);
	const shipment = await Shipment.findOne({ fulfillmentId: fulfillment._id });

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Fulfillment retrieved",
		data: {
			fulfillmentId: String(fulfillment._id),
			status: fulfillment.status,
			shipment: shipment
				? {
						status: shipment.status,
						awb: shipment.awb,
						courierName: shipment.courierName,
						labelUrl: shipment.labelUrl,
						manifestUrl: shipment.manifestUrl,
				  }
				: null,
		},
	});
});

/**
 * Triggers document generation for a shipment via Shiprocket.
 * Requests shipping label PDF and parcel dispatch manifest,
 * saving the URLs into the local Shipment record for seller printing.
 */
export const generateShipmentDocuments = catchAsync(async (req: Request, res: Response) => {
	const { fulfillmentId } = req.params;

	const fulfillment = await Fulfillment.findById(fulfillmentId);
	if (!fulfillment) {
		throw new AppError(httpStatus.NOT_FOUND, "Fulfillment not found");
	}

	if (req.user?.role !== "admin" && req.user?.email !== fulfillment.sellerEmail) {
		throw new AppError(httpStatus.FORBIDDEN, "You do not have access to this fulfillment");
	}

	const shipment = await Shipment.findOne({ fulfillmentId: fulfillment._id });
	if (!shipment?.providerShipmentId) {
		throw new AppError(
			httpStatus.CONFLICT,
			"No Shiprocket shipment exists yet for this fulfillment - ship it first"
		);
	}

	if (shipment.labelUrl && shipment.manifestUrl) {
		return sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Documents already generated",
			data: { labelUrl: shipment.labelUrl, manifestUrl: shipment.manifestUrl },
		});
	}

	let labelUrl = shipment.labelUrl;
	let manifestUrl = shipment.manifestUrl;

	if (!labelUrl) {
		try {
			const labelResponse = await generateLabelAndManifest([shipment.providerShipmentId]);
			labelUrl = labelResponse?.label_url || labelResponse?.data?.label_url;
		} catch (error) {
			logger.error(`⚠️ Label generation failed for shipment ${shipment._id}:`, error);
		}
	}

	if (!manifestUrl) {
		try {
			const manifestResponse = await generateManifest([shipment.providerShipmentId]);
			manifestUrl = manifestResponse?.manifest_url || manifestResponse?.data?.manifest_url;
		} catch (error) {
			logger.error(`⚠️ Manifest generation failed for shipment ${shipment._id}:`, error);
		}
	}

	if (!labelUrl && !manifestUrl) {
		throw new AppError(httpStatus.BAD_GATEWAY, "Shiprocket did not return a label or manifest URL");
	}

	if (labelUrl) shipment.labelUrl = labelUrl;
	if (manifestUrl) shipment.manifestUrl = manifestUrl;
	await shipment.save();

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Shipment documents generated",
		data: { labelUrl, manifestUrl },
	});
});
