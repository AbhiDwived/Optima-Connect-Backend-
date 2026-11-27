import { Schema, model } from 'mongoose';
import { IInquiry } from './inquiry.interface';

/**
 * Mongoose schema for customer inquiries and bulk quote requests.
 * Persists commercial buyer leads across product pages, RFQs, and WhatsApp interactions.
 */
const inquirySchema = new Schema<IInquiry>(
  {
    /** Customer contact name */
    name: { type: String, required: true },

    /** Contact email address */
    email: { type: String, required: true },

    /** Contact phone number */
    phone: { type: String, required: true },

    /** Requested bulk quantity */
    quantity: { type: Number, required: true },

    /** Optional buyer company name */
    companyName: { type: String, trim: true },

    /** Optional buyer GST identification number */
    gstin: { type: String, trim: true, uppercase: true },

    /** Optional customer requirements or comments */
    message: { type: String },

    /** Associated product ID */
    productId: { type: String },

    /** Associated product name */
    productName: { type: String },

    /** Associated product category */
    productCategory: { type: String },

    /** Ingestion channel */
    source: {
      type: String,
      enum: ['product', 'general', 'whatsapp'],
      default: 'product',
    },

    /** Follow-up resolution status */
    status: {
      type: String,
      enum: ['pending', 'contacted', 'resolved'],
      default: 'pending'
    },

    /** Session ID linking this inquiry to customer journey */
    sessionId: {
      type: String,
      index: true,
    },
  },
  { timestamps: true }
);

export const Inquiry = model<IInquiry>('Inquiry', inquirySchema);