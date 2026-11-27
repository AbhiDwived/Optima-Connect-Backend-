import { Types, Document } from 'mongoose';

export type TQuotationItem = {
  productId?: Types.ObjectId | string;
  name: string;
  sku?: string;
  hsnCode?: string;
  sacCode?: string;
  image?: string;
  quantity: number;
  unit: string; // 'Pcs', 'Sets', 'Boxes', 'Meters', 'Kg', 'Packets', etc.
  originalPrice: number; // MRP or listing price
  unitPrice: number; // negotiated base unit price
  discountPercent?: number; // base standard discount %
  extraDiscountPercent?: number; // extra item discount % to increase discount
  discountAmount?: number; // total discount amount per unit in ₹
  grossAmount: number; // quantity * originalPrice (or unitPrice)
  taxableValue: number;
  gstRate: number; // 0, 3, 5, 12, 18, 28
  cgst?: number;
  sgst?: number;
  igst?: number;
  totalAmount: number;
};

export type TQuotationAddress = {
  name?: string;
  phone?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstin?: string;
};

export type TQuotationCustomer = {
  name: string;
  phone: string;
  email?: string;
  companyName?: string;
  gstin?: string;
  cin?: string;
  pan?: string;
  billingAddress: TQuotationAddress;
  shippingAddress: TQuotationAddress;
  customerPoRef?: string;
};

export type TQuotationStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'converted';

export interface IQuotation {
  quoteNumber: string; // e.g. IG-QT-2026-0001
  quoteDate: Date;
  validUntil: Date;
  validityDays: number; // default 7
  customer: TQuotationCustomer;

  sellerState: string; // default 'Delhi'
  placeOfSupply: string;
  isIntrastate: boolean;

  items: TQuotationItem[];

  totalQuantity: number;
  totalGrossAmount: number;
  totalOriginalAmount: number;
  totalProductDiscount: number;
  orderDiscount: number; // extra commercial order discount
  orderCouponCode?: string;
  shippingCost: number; // freight charges
  totalTaxableValue: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  grandTotal: number;
  grandTotalWords?: string;

  showDiscountBreakdown: boolean; // whether to show list price and discount on PDF

  paymentTerms?: string;
  deliveryTerms?: string;
  notes?: string;

  status: TQuotationStatus;
  statusHistory?: Array<{
    status: TQuotationStatus;
    changedAt: Date;
    note?: string;
  }>;

  publicToken: string; // unique token for customer web-view link
  convertedOrderId?: string;
  createdBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

export type TQuotationDocument = IQuotation & Document;
