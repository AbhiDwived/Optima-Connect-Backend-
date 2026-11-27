import { Schema, model } from 'mongoose';
import { IQuotation, TQuotationItem } from './quotation.interface';
import crypto from 'crypto';

const quotationItemSchema = new Schema<TQuotationItem>(
  {
    productId: { type: Schema.Types.Mixed },
    name: { type: String, required: true },
    sku: { type: String },
    hsnCode: { type: String },
    sacCode: { type: String },
    image: { type: String },
    quantity: { type: Number, required: true, min: 1 },
    unit: { type: String, default: 'Pcs' },
    originalPrice: { type: Number, required: true, default: 0 },
    unitPrice: { type: Number, required: true, default: 0 },
    discountPercent: { type: Number, default: 0 },
    extraDiscountPercent: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    grossAmount: { type: Number, required: true, default: 0 },
    taxableValue: { type: Number, required: true, default: 0 },
    gstRate: { type: Number, required: true, default: 18 },
    cgst: { type: Number, default: 0 },
    sgst: { type: Number, default: 0 },
    igst: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

const quotationAddressSchema = new Schema(
  {
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: 'Delhi' },
    pincode: { type: String, default: '' },
    gstin: { type: String, default: '' },
  },
  { _id: false }
);

const quotationSchema = new Schema<IQuotation>(
  {
    quoteNumber: { type: String, required: true, unique: true, index: true },
    quoteDate: { type: Date, required: true, default: Date.now },
    validUntil: { type: Date, required: true },
    validityDays: { type: Number, default: 7 },

    customer: {
      name: { type: String, required: true },
      phone: { type: String, required: true, index: true },
      email: { type: String, index: true },
      companyName: { type: String },
      gstin: { type: String },
      cin: { type: String },
      pan: { type: String },
      billingAddress: { type: quotationAddressSchema, required: true },
      shippingAddress: { type: quotationAddressSchema, required: true },
      customerPoRef: { type: String },
    },

    sellerState: { type: String, default: 'Delhi' },
    placeOfSupply: { type: String, required: true },
    isIntrastate: { type: Boolean, default: false },

    items: { type: [quotationItemSchema], required: true },

    totalQuantity: { type: Number, required: true, default: 0 },
    totalGrossAmount: { type: Number, required: true, default: 0 },
    totalOriginalAmount: { type: Number, default: 0 },
    totalProductDiscount: { type: Number, default: 0 },
    orderDiscount: { type: Number, default: 0 },
    orderCouponCode: { type: String },
    shippingCost: { type: Number, default: 0 },
    totalTaxableValue: { type: Number, required: true, default: 0 },
    totalCgst: { type: Number, default: 0 },
    totalSgst: { type: Number, default: 0 },
    totalIgst: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true, default: 0 },
    grandTotalWords: { type: String },

    showDiscountBreakdown: { type: Boolean, default: true },

    paymentTerms: {
      type: String,
      default: '100% advance against Proforma / Quotation confirmation.',
    },
    deliveryTerms: {
      type: String,
      default: 'Dispatch within 2-4 business days after confirmation.',
    },
    notes: { type: String },

    status: {
      type: String,
      enum: ['draft', 'sent', 'viewed', 'approved', 'rejected', 'expired', 'converted'],
      default: 'draft',
      index: true,
    },
    statusHistory: [
      {
        status: { type: String },
        changedAt: { type: Date, default: Date.now },
        note: { type: String },
      },
    ],

    publicToken: {
      type: String,
      unique: true,
      index: true,
      default: () => crypto.randomBytes(16).toString('hex'),
    },
    convertedOrderId: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

quotationSchema.index({ createdAt: -1 });

export const Quotation = model<IQuotation>('Quotation', quotationSchema);
