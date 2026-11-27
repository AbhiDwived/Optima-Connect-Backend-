/**
 * Loosely-typed views of the order payloads consumed by the GST invoice /
 * shipping-label generators. Orders reach these generators from several
 * producers (fresh checkouts, legacy documents, ad-hoc controller payloads), so
 * nearly every field is optional and the generators apply their own fallbacks.
 * Only the fields the generators actually read are declared; producers may
 * attach extra keys, hence the index signatures.
 */

/** Timestamp representations accepted by `new Date(...)`. */
export type InvoiceDateInput = Date | string | number;

/** One purchased line item on an invoice / label. */
export interface InvoiceLineItem {
	productId?: unknown;
	name?: string;
	title?: string;
	productName?: string;
	quantity: number;
	price: number;
	finalPrice?: number;
	originalPrice?: number;
	mrp?: number;
	discount?: number;
	gstRate?: number;
	taxRate?: number;
	hsnCode?: string;
	hsn?: string;
	sacCode?: string;
	category?: string;
	grossAmount?: number;
	taxableValue?: number;
	taxAmount?: number;
	total?: number;
	sellerEmail?: string;
	sellerName?: string;
	sku?: string;
	brand?: string;
	color?: string;
	size?: string;
	[key: string]: unknown;
}

/** Postal address block found on buyer / seller / shipping objects. */
export interface InvoiceAddress {
	address?: string;
	city?: string;
	state?: string;
	pincode?: string;
	postalCode?: string;
	gstin?: string;
	[key: string]: unknown;
}

/** Full order payload handed to the invoice / label generators. */
export interface InvoiceOrderData {
	orderId: string;
	invoiceNumber?: string;
	invoiceDate?: InvoiceDateInput;
	dispatchDate?: InvoiceDateInput;
	orderDate?: InvoiceDateInput;
	createdAt?: InvoiceDateInput;
	shippedAt?: InvoiceDateInput;
	status?: string;

	sellerId?: string;
	sellerState?: string;
	seller?: InvoiceAddress & { brand?: { address?: InvoiceAddress } };
	/** Warehouse / brand address the parcel ships from (single-seller orders). */
	actualSeller?: InvoiceAddress | null;

	buyerId?: unknown;
	buyer?: InvoiceAddress;
	buyerName?: string;
	buyerAddress?: string;
	buyerCity?: string;
	buyerPhone?: string;
	buyerState?: string;
	buyerPincode?: string;
	buyerGstin?: string;
	buyerCompanyName?: string;
	buyerPan?: string;

	shippingDetails?: InvoiceAddress & { fullName?: string; phone?: string; companyName?: string; pan?: string };
	shippingAddress?: InvoiceAddress;
	shipping?: { deliveryCharges?: number };
	manualShippingDetails?: unknown;

	paymentMethod?: string;
	adminPaymentStatus?: string;
	transactionId?: string;
	taxType?: string;
	taxRegion?: string;
	gstRate?: number;

	items: InvoiceLineItem[];
	subtotal?: number;
	totalAmount?: number;
	originalAmount?: number;
	totalMrp?: number;
	discount?: number;
	totalDiscount?: number;
	totalTax?: number;
	grandTotal?: number;
	cgst?: number;
	sgst?: number;
	igst?: number;

	shippingCharges?: number;
	deliveryCharges?: number;
	deliveryFee?: number;
	shippingFee?: number;
	platformFee?: number;
	deliveryGstRate?: number;
	deliveryHsn?: string;
	defaultHsn?: string;
	deliveryTaxAmount?: number;

	awbNumber?: string;
	shiprocketOrderId?: string;
	courierName?: string;
	trackingUrl?: string;

	frontendUrl?: string;
	websiteUrl?: string;
	platformUrl?: string;

	[key: string]: unknown;
}

/** Per-line / per-charge GST split returned by the calculators. */
export interface GSTLineCalculation {
	cgst: number;
	sgst: number;
	igst: number;
	taxableValue: number;
	totalAmount: number;
}
