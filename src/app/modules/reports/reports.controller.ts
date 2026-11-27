import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { ReportsServices } from "./reports.service";

/**
 * Retrieves statutory tax collection summaries and monthly breakdown for the authenticated merchant.
 * Extracts `startDate` and `endDate` query parameters to bound the reporting window.
 * Enforces strict multi-tenant isolation by binding the seller query to `req.user.email` from the
 * verified session, preventing sellers from accessing another merchant's tax liabilities.
 */
const getSellerTaxReport = catchAsync(async (req, res) => {
	const { startDate, endDate } = req.query;
	const sellerId = req.user.email; 

	const report = await ReportsServices.getSellerTaxReport(
		sellerId,
		startDate ? new Date(startDate as string) : undefined,
		endDate ? new Date(endDate as string) : undefined
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Seller tax report retrieved successfully",
		data: report
	});
});

/**
 * Generates an administrative tax report summarizing platform-wide tax collections.
 * Accepts optional `startDate` and `endDate` query parameters for fiscal quarter or annual reporting.
 * Aggregates overall tax collected, state/region-wise distributions for GST return reconciliation,
 * and identifies the top 10 merchants generating platform tax liabilities.
 */
const getAdminTaxReport = catchAsync(async (req, res) => {
	const { startDate, endDate } = req.query;

	const report = await ReportsServices.getAdminTaxReport(
		startDate ? new Date(startDate as string) : undefined,
		endDate ? new Date(endDate as string) : undefined
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Admin tax report retrieved successfully",
		data: report
	});
});

/**
 * Executes a platform audit for order and invoicing statutory compliance.
 * Accepts optional `startDate` and `endDate` query parameters to audit checkout orders.
 * Scans for checkout orders missing tax calculations and orders without generated tax invoices,
 * returning concrete discrepancy counts and a computed 0-100 compliance health score.
 */
const getComplianceReport = catchAsync(async (req, res) => {
	const { startDate, endDate } = req.query;

	const report = await ReportsServices.getComplianceReport(
		startDate ? new Date(startDate as string) : undefined,
		endDate ? new Date(endDate as string) : undefined
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Compliance report retrieved successfully",
		data: report
	});
});

export const ReportsControllers = {
	getSellerTaxReport,
	getAdminTaxReport,
	getComplianceReport
};