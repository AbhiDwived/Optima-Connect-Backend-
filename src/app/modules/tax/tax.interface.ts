import { Document } from "mongoose";

/**
 * Interface representing a statutory Tax Region or State jurisdiction.
 * Stores regional tax rules, default GST/VAT rates, and split ratios for intra-state vs inter-state supply.
 */
export interface TTaxRegion extends Document {
	/** Full name of the state or union territory (e.g. 'Uttar Pradesh', 'Maharashtra') */
	regionName: string;

	/** Two-letter official ISO/GST state code (e.g. 'UP', 'MH', 'DL') */
	regionCode: string;

	/** Total effective tax rate percentage (e.g., 18 for 18% GST) */
	taxRate: number;

	/** Classification of tax framework applicable in this region */
	taxType: "GST" | "VAT";

	/** Central tax component for intra-state supply (e.g., 9% CGST in an 18% slab) */
	centralTax?: number;

	/** State tax component for intra-state supply (e.g., 9% SGST in an 18% slab) */
	stateTax?: number;

	/** Integrated tax component for inter-state supply (e.g., 18% IGST in an 18% slab) */
	integratedTax?: number;

	/** Default Harmonized System of Nomenclature (HSN) code if applicable */
	hsnCode?: string;

	/** Whether this tax region is currently active for tax calculation lookups */
	isActive: boolean;
}

/**
 * Result structure of a dual-tier Indian GST calculation.
 * Distinguishes intra-state (CGST + SGST) from inter-state (IGST) taxation.
 */
export interface TGSTCalculation {
	/** Net taxable merchandise amount before taxes */
	subtotal: number;

	/** Central Goods and Services Tax amount */
	cgst: number;

	/** State Goods and Services Tax amount */
	sgst: number;

	/** Integrated Goods and Services Tax amount */
	igst: number;

	/** Total tax levied (cgst + sgst OR igst) */
	totalTax: number;

	/** Final invoice payable amount inclusive of taxes (subtotal + totalTax) */
	totalAmount: number;

	/** Type of supply based on seller and buyer state comparison */
	taxType: "INTRASTATE" | "INTERSTATE";
}

/**
 * General tax calculation structure used by legacy and region-based calculation endpoints.
 */
export interface TTaxCalculation {
	/** Net taxable amount */
	subtotal: number;

	/** Cumulative tax amount */
	taxAmount: number;

	/** Gross payable total */
	totalAmount: number;

	/** Itemized regional tax breakdown */
	taxBreakdown: {
		centralTax?: number;
		stateTax?: number;
		integratedTax?: number;
		totalTax: number;
	};

	/** Intra-state vs inter-state classification */
	taxType?: "INTRASTATE" | "INTERSTATE";
}

/**
 * Interface representing a legally compliant Tax Invoice document.
 * Records commercial transaction details, seller identity, buyer identity,
 * line item tax breakdowns, and generated PDF storage references.
 */
export interface TInvoice extends Document {
	/** Official sequential invoice number (e.g. 'OCPL/ONLINE/01/2026-27') */
	invoiceNumber: string;

	/** Foreign key reference to the corresponding Checkout order */
	orderId: string;

	/** Primary seller ID or platform legal entity ID */
	sellerId: string;

	/** Array of seller emails involved in multi-vendor orders for tenant isolation */
	sellerEmails?: string[];

	/** User ID or customer identifier of the buyer */
	buyerId: string;

	/** Official invoice issuance date */
	invoiceDate: Date;

	/** Date parcel was physically dispatched */
	dispatchDate?: Date;

	/** Statutory payment due date */
	dueDate: Date;

	/** Itemized line items snapshot at the time of invoice creation */
	items: Array<{
		productId: string;
		name: string;
		quantity: number;
		price: number;
		taxRate: number;
		taxAmount: number;
		total: number;
		sellerEmail?: string;
	}>;

	/** Cumulative taxable subtotal */
	subtotal: number;

	/** Total tax calculated across all line items */
	totalTax: number;

	/** Final commercial total payable (subtotal + totalTax + shipping) */
	grandTotal: number;

	/** Tax jurisdiction code under which the invoice was levied */
	taxRegion: string;

	/** Relative filesystem path to the generated PDF document */
	pdfPath?: string;

	/** Version identifier of the HTML/CSS invoice template used to render the PDF */
	templateVersion?: string;

	/** Lifecycle status of the invoice document */
	status: "generated" | "sent" | "paid";
}