import { TaxRegion, Invoice } from "./tax.model";
import { TTaxCalculation } from "./tax.interface";
import { getNextInvoiceSequence } from "./invoiceSequence.model";
import PDFDocument from "pdfkit";
import { uploadPrivateObjectToS3 } from "../../utils/s3Upload";
import { InvoiceOrderData } from "./invoice.types";

/**
 * Service class handling regional tax computations, PDFKit-based fallback invoice rendering,
 * and aggregate tax reporting.
 */
class TaxService {
	/**
	 * Calculate taxes for a merchandise subtotal according to a regional tax profile.
	 * Queries the active TaxRegion document by regionCode and computes central/state splits.
	 *
	 * @param subtotal Net amount before taxes
	 * @param regionCode Two-letter regional code (e.g. 'UP', 'DL')
	 * @returns Detailed tax calculation breakdown
	 */
	async calculateTax(subtotal: number, regionCode: string): Promise<TTaxCalculation> {
		const region = await TaxRegion.findOne({ regionCode, isActive: true });
		if (!region) throw new Error("Tax region not found");

		const taxAmount = (subtotal * region.taxRate) / 100;
		const centralTax = region.centralTax ? (subtotal * region.centralTax) / 100 : 0;
		const stateTax = region.stateTax ? (subtotal * region.stateTax) / 100 : 0;

		return {
			subtotal,
			taxAmount,
			totalAmount: subtotal + taxAmount,
			taxBreakdown: {
				centralTax,
				stateTax,
				totalTax: taxAmount
			}
		};
	}

	/**
	 * Generate a fallback commercial PDF invoice using PDFKit and record the invoice in the database.
	 * Disallows invoice generation for canceled orders to maintain statutory tax compliance.
	 *
	 * @param orderData Full order details including items, buyer, seller, subtotal, and tax totals
	 * @returns S3 object key of the generated invoice PDF (private bucket, no public URL)
	 */
	async generateInvoice(orderData: InvoiceOrderData): Promise<string> {
		if (!orderData || !orderData.orderId || !orderData.items || !Array.isArray(orderData.items) || orderData.items.length === 0) {
			throw new Error("Invalid order data for tax invoice generation");
		}

		if (orderData.status && (orderData.status.toLowerCase() === 'canceled' || orderData.status.toLowerCase() === 'cancelled')) {
			throw new Error("Tax invoice cannot be generated for a canceled order");
		}

		// Determine appropriate invoice date from available order timestamps
		const invoiceDate = orderData.invoiceDate
			? new Date(orderData.invoiceDate)
			: (orderData.orderDate
				? new Date(orderData.orderDate)
				: (orderData.createdAt ? new Date(orderData.createdAt) : new Date()));

		// Allocate atomic invoice number from sequential counter if not already assigned
		let invoiceNumber = orderData.invoiceNumber;
		if (!invoiceNumber) {
			const seqResult = await getNextInvoiceSequence('OCPL/ONLINE', invoiceDate);
			invoiceNumber = seqResult.invoiceNumber;
			orderData.invoiceNumber = invoiceNumber;
		}

		const safeFilename = invoiceNumber.replace(/[/\\:]/g, '_');
		const pdfPath = `invoices/${safeFilename}.pdf`;

		const formattedInvoiceDate = isNaN(invoiceDate.getTime()) ? new Date().toLocaleDateString('en-GB') : invoiceDate.toLocaleDateString('en-GB');

		// Render minimal PDF invoice document into an in-memory buffer, then upload to S3
		const doc = new PDFDocument();
		const chunks: Buffer[] = [];
		doc.on('data', (chunk) => chunks.push(chunk));
		const pdfBufferPromise = new Promise<Buffer>((resolve, reject) => {
			doc.on('end', () => resolve(Buffer.concat(chunks)));
			doc.on('error', reject);
		});

		doc.fontSize(20).text('INVOICE', 50, 50);
		doc.fontSize(12).text(`Invoice #: ${invoiceNumber}`, 50, 80);
		doc.text(`Date: ${formattedInvoiceDate}`, 50, 100);

		doc.text(`Order ID: ${orderData.orderId}`, 50, 130);
		doc.text(`Total: ₹${orderData.grandTotal}`, 50, 150);
		doc.text(`Tax: ₹${orderData.totalTax}`, 50, 170);

		doc.end();

		const pdfBuffer = await pdfBufferPromise;
		await uploadPrivateObjectToS3(pdfBuffer, pdfPath, 'application/pdf');

		// Record the generated invoice document in the database
		await Invoice.create({
			invoiceNumber,
			orderId: orderData.orderId,
			sellerId: orderData.sellerId,
			buyerId: orderData.buyerId,
			invoiceDate,
			dispatchDate: orderData.dispatchDate ? new Date(orderData.dispatchDate) : invoiceDate,
			dueDate: new Date(invoiceDate.getTime() + 30 * 24 * 60 * 60 * 1000),
			items: orderData.items,
			subtotal: orderData.subtotal,
			totalTax: orderData.totalTax,
			grandTotal: orderData.grandTotal,
			taxRegion: orderData.taxRegion,
			pdfPath
		});

		return pdfPath;
	}

	/**
	 * Retrieve aggregated tax liabilities grouped by tax region within an optional date window.
	 * When sellerId is provided, isolates the aggregation to line items belonging to that specific merchant.
	 *
	 * @param sellerId Optional seller email or ID to filter merchant orders
	 * @param startDate Optional starting date of the reporting window
	 * @param endDate Optional ending date of the reporting window
	 * @returns Array of regional tax aggregation totals
	 */
	async getTaxReports(sellerId?: string, startDate?: Date, endDate?: Date) {
		const dateFilter: { invoiceDate?: { $gte: Date; $lte: Date } } = {};
		if (startDate && endDate) {
			dateFilter.invoiceDate = { $gte: startDate, $lte: endDate };
		}

		if (sellerId) {
			// Seller-specific report: unwind line items and filter by seller email
			return await Invoice.aggregate([
				{ $match: { ...dateFilter, $or: [{ sellerId }, { sellerEmails: sellerId }] } },
				{ $unwind: "$items" },
				{ $match: { $or: [{ "items.sellerEmail": sellerId }, { "items.sellerEmail": { $exists: false } }] } },
				{
					$group: {
						_id: "$taxRegion",
						totalTax: { $sum: "$items.taxAmount" },
						totalSales: { $sum: "$items.total" },
						invoiceIds: { $addToSet: "$_id" }
					}
				},
				{
					$project: {
						_id: 1,
						totalTax: 1,
						totalSales: 1,
						invoiceCount: { $size: "$invoiceIds" }
					}
				}
			]);
		}

		// Platform-wide administrative report: group all invoices by tax jurisdiction
		return await Invoice.aggregate([
			{ $match: dateFilter },
			{
				$group: {
					_id: "$taxRegion",
					totalTax: { $sum: "$totalTax" },
					totalSales: { $sum: "$grandTotal" },
					invoiceCount: { $sum: 1 }
				}
			}
		]);
	}
}

export const TaxServices = new TaxService();