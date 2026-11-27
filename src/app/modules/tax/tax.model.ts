import { Schema, model } from "mongoose";
import { TTaxRegion, TInvoice } from "./tax.interface";

/**
 * Mongoose Schema definition for Tax Regions.
 * Stores state and regional tax profiles with unique regionCode enforcement (e.g. 'UP', 'MH').
 */
const taxRegionSchema = new Schema<TTaxRegion>({
	regionName: { type: String, required: true },
	regionCode: { type: String, required: true, unique: true },
	taxRate: { type: Number, required: true },
	taxType: { type: String, enum: ["GST", "VAT"], required: true },
	centralTax: { type: Number },
	stateTax: { type: Number },
	integratedTax: { type: Number },
	hsnCode: { type: String },
	isActive: { type: Boolean, default: true }
}, { timestamps: true });

/**
 * Mongoose Schema definition for commercial Tax Invoices.
 * Guarantees legal uniqueness of `invoiceNumber` and maintains itemized snapshots
 * of pricing and taxes at the moment of order billing.
 */
const invoiceSchema = new Schema<TInvoice>({
	invoiceNumber: { type: String, required: true, unique: true },
	orderId: { type: String, required: true },
	sellerId: { type: String, required: true },
	sellerEmails: { type: [String], default: [] },
	buyerId: { type: String, required: true },
	invoiceDate: { type: Date, required: true },
	dispatchDate: { type: Date },
	dueDate: { type: Date, required: true },
	items: [{
		productId: { type: String, required: true },
		name: { type: String, required: true },
		quantity: { type: Number, required: true },
		price: { type: Number, required: true },
		taxRate: { type: Number, required: true },
		taxAmount: { type: Number, required: true },
		total: { type: Number, required: true },
		sellerEmail: { type: String }
	}],
	subtotal: { type: Number, required: true },
	totalTax: { type: Number, required: true },
	grandTotal: { type: Number, required: true },
	taxRegion: { type: String, required: true },
	pdfPath: { type: String },
	templateVersion: { type: String },
	status: { type: String, enum: ["generated", "sent", "paid"], default: "generated" }
}, { timestamps: true });

export const TaxRegion = model<TTaxRegion>("TaxRegion", taxRegionSchema);
export const Invoice = model<TInvoice>("Invoice", invoiceSchema);