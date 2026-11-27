import { Invoice } from "../tax/tax.model";
import Checkout from "../checkout/checkout.model";

/**
 * Service orchestrating financial reporting, fiscal reconciliations, and statutory compliance audits:
 * 1. Seller Tax Reporting: Aggregates merchant-specific tax collections and monthly breakdown.
 * 2. Admin Tax Analytics: Compiles platform-wide tax totals, state/region distributions, and top merchants.
 * 3. Compliance Auditing: Scans order records for missing tax amounts and un-invoiced checkouts.
 */
class ReportsService {
	/**
	 * Generates a comprehensive tax collection report for a specific merchant over an optional date range:
	 * 1. Summary Aggregation: Unwinds invoice items, filters line items by the seller's email,
	 *    and computes total tax collected, gross sales, unique invoice count, and average tax rate.
	 * 2. Monthly Trajectory: Groups by invoice year and month to display historical tax collection
	 *    trends in reverse chronological order for merchant accounting and filing.
	 */
	async getSellerTaxReport(sellerId: string, startDate?: Date, endDate?: Date) {
		const dateFilter: { invoiceDate?: { $gte: Date; $lte: Date } } = {};
		if (startDate && endDate) {
			dateFilter.invoiceDate = { $gte: startDate, $lte: endDate };
		}

		const matchFilter = { ...dateFilter, $or: [{ sellerId }, { sellerEmails: sellerId }] };
		const itemMatch = { $or: [{ "items.sellerEmail": sellerId }, { "items.sellerEmail": { $exists: false } }] };

		const taxSummary = await Invoice.aggregate([
			{ $match: matchFilter },
			{ $unwind: "$items" },
			{ $match: itemMatch },
			{
				$group: {
					_id: null,
					totalTaxCollected: { $sum: "$items.taxAmount" },
					totalSales: { $sum: "$items.total" },
					invoiceIds: { $addToSet: "$_id" },
					avgTaxRate: { $avg: { $divide: ["$items.taxAmount", { $max: ["$items.total", 1] }] } }
				}
			},
			{
				$project: {
					_id: 0,
					totalTaxCollected: 1,
					totalSales: 1,
					totalInvoices: { $size: "$invoiceIds" },
					avgTaxRate: 1
				}
			}
		]);

		const monthlyBreakdown = await Invoice.aggregate([
			{ $match: matchFilter },
			{ $unwind: "$items" },
			{ $match: itemMatch },
			{
				$group: {
					_id: {
						year: { $year: "$invoiceDate" },
						month: { $month: "$invoiceDate" }
					},
					monthlyTax: { $sum: "$items.taxAmount" },
					monthlySales: { $sum: "$items.total" },
					invoiceIds: { $addToSet: "$_id" }
				}
			},
			{
				$project: {
					_id: 1,
					monthlyTax: 1,
					monthlySales: 1,
					invoiceCount: { $size: "$invoiceIds" }
				}
			},
			{ $sort: { "_id.year": -1, "_id.month": -1 } }
		]);

		return {
			summary: taxSummary[0] || {},
			monthlyBreakdown
		};
	}

	/**
	 * Compiles high-level platform fiscal analytics across all issued tax invoices:
	 * 1. Platform Summary: Aggregates gross marketplace merchandise value (GMV), total taxes collected,
	 *    and total invoice volume.
	 * 2. Regional Breakdown: Groups by `taxRegion` (Indian state/UT code) to facilitate statutory
	 *    interstate (IGST) vs intrastate (CGST + SGST) tax filing reconciliations.
	 * 3. Top Sellers: Identifies the top 10 merchants generating the highest tax liabilities.
	 */
	async getAdminTaxReport(startDate?: Date, endDate?: Date) {
		const filter: { invoiceDate?: { $gte: Date; $lte: Date } } = {};
		if (startDate && endDate) {
			filter.invoiceDate = { $gte: startDate, $lte: endDate };
		}

		const platformSummary = await Invoice.aggregate([
			{ $match: filter },
			{
				$group: {
					_id: null,
					totalTaxCollected: { $sum: "$totalTax" },
					totalPlatformSales: { $sum: "$grandTotal" },
					totalInvoices: { $sum: 1 }
				}
			}
		]);

		const regionWiseBreakdown = await Invoice.aggregate([
			{ $match: filter },
			{
				$group: {
					_id: "$taxRegion",
					regionTax: { $sum: "$totalTax" },
					regionSales: { $sum: "$grandTotal" },
					invoiceCount: { $sum: 1 }
				}
			}
		]);

		const sellerWiseBreakdown = await Invoice.aggregate([
			{ $match: filter },
			{ $unwind: "$items" },
			{
				$group: {
					_id: { $ifNull: ["$items.sellerEmail", "$sellerId"] },
					sellerTax: { $sum: "$items.taxAmount" },
					sellerSales: { $sum: "$items.total" },
					invoiceIds: { $addToSet: "$_id" }
				}
			},
			{
				$project: {
					_id: 1,
					sellerTax: 1,
					sellerSales: 1,
					invoiceCount: { $size: "$invoiceIds" }
				}
			},
			{ $sort: { sellerTax: -1 } },
			{ $limit: 10 }
		]);

		return {
			platformSummary: platformSummary[0] || {},
			regionWiseBreakdown,
			topSellersByTax: sellerWiseBreakdown
		};
	}

	/**
	 * Executes an automated statutory compliance audit across checkout orders:
	 * 1. Zero/Missing Tax Audit: Counts orders where `taxAmount` is 0 or missing, or `taxRegion` is undefined.
	 * 2. Missing Invoice Audit: Aggregates checkout orders and performs a `$lookup` join with the `invoices`
	 *    collection to detect orders completed without generating an official tax invoice.
	 * 3. Compliance Health Score: Computes an algorithmic score between 0 and 100, heavily penalizing
	 *    uncalculated tax (-2 pts per order) and missing invoices (-1 pt per order).
	 */
	async getComplianceReport(startDate?: Date, endDate?: Date) {
		const filter: { createdAt?: { $gte: Date; $lte: Date } } = {};
		if (startDate && endDate) {
			filter.createdAt = { $gte: startDate, $lte: endDate };
		}

		const ordersWithoutTax = await Checkout.find({
			...filter,
			$or: [
				{ taxAmount: { $exists: false } },
				{ taxAmount: 0 },
				{ taxRegion: { $exists: false } }
			]
		}).countDocuments();

		const ordersWithoutInvoices = await Checkout.aggregate([
			{ $match: filter },
			{
				$lookup: {
					from: "invoices",
					localField: "_id",
					foreignField: "orderId",
					as: "invoice"
				}
			},
			{ $match: { invoice: { $size: 0 } } },
			{ $count: "ordersWithoutInvoices" }
		]);

		return {
			ordersWithoutTax,
			ordersWithoutInvoices: ordersWithoutInvoices[0]?.ordersWithoutInvoices || 0,
			complianceScore: Math.max(0, 100 - (ordersWithoutTax * 2) - (ordersWithoutInvoices[0]?.ordersWithoutInvoices || 0))
		};
	}
}

export const ReportsServices = new ReportsService();