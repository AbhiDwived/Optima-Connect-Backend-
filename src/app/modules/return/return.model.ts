import { Schema, model } from 'mongoose';
import { TRMARequest } from './return.interface';

/**
 * Mongoose schema definition for the Return Merchandise Authorization (RMA) model:
 * Persists customer return and exchange tickets, linking buyers, merchants, orders,
 * reverse courier tracking, and financial refunds.
 */
const returnSchema = new Schema<TRMARequest>(
  {
    // Foreign key reference to the customer's checkout order
    orderId: { type: String, required: true, ref: 'Checkout' },
    // Foreign key reference to the authenticated buyer account
    userId: { type: String, required: true, ref: 'User' },
    // Foreign key reference to the merchant fulfilling the order items
    sellerId: { type: Schema.Types.ObjectId, required: true, ref: 'Seller' },
    // Distinction between return for refund vs exchange for replacement
    requestType: { type: String, enum: ['RETURN', 'EXCHANGE'], required: true, default: 'RETURN' },
    // Itemized list of returned products and customer condition assessment
    items: [{
      productId: { type: String, required: true },
      quantity: { type: Number, required: true },
      reason: { type: String, required: true },
      condition: { type: String }
    }],
    // Variant specifications for exchange fulfillment
    exchangeDetails: {
      requestedColor: { type: String },
      requestedSize: { type: String },
      note: { type: String }
    },
    // High-level reason categorization and detailed description
    reason: { type: String, required: true },
    description: { type: String },
    photos: [{ type: String }],
    // Lifecycle state machine tracking reverse workflow progression
    status: {
      type: String,
      enum: [
        'PENDING_SELLER_REVIEW',
        'APPROVED',
        'REJECTED',
        'PENDING_ADMIN_REVIEW',
        'AWAITING_RECEIPT',
        'QC_PENDING',
        'QC_REJECTED',
        'REFUND_PROCESSED',
        'COMPLETED'
      ],
      default: 'PENDING_SELLER_REVIEW'
    },
    // Merchant initial review response
    sellerResponse: {
      decision: { type: String, enum: ['APPROVED', 'REJECTED', 'MORE_INFO_REQUIRED'] },
      message: { type: String },
      respondedAt: { type: Date }
    },
    // Administrative arbitration override
    adminOverride: {
      decision: { type: String, enum: ['APPROVED', 'REJECTED'] },
      message: { type: String },
      overriddenBy: { type: String },
      overriddenAt: { type: Date }
    },
    // Financial disbursement records
    refundDetails: {
      amount: { type: Number },
      method: { type: String, enum: ['WALLET', 'ORIGINAL_PAYMENT'] },
      processedAt: { type: Date },
      transactionId: { type: String }
    },
    // Reverse carrier integration identifiers (Shiprocket)
    shiprocketReturnOrderId: { type: Number },
    shiprocketReturnShipmentId: { type: Number },
    reversePickupAwb: { type: String },
    shiprocketReturnResponse: { type: Schema.Types.Mixed },
    shiprocketReturnError: { type: Schema.Types.Mixed },
    reverseShipmentStatus: { type: String },
    // Chronological tracking checkpoints from reverse courier partner
    reverseTrackingEvents: [{
      status: { type: String, required: true },
      rawStatus: { type: String },
      location: { type: String },
      remark: { type: String },
      receivedAt: { type: Date, required: true }
    }],
    // Quality check audit verdict upon receipt at vendor warehouse
    qcDecision: {
      decision: { type: String, enum: ['PASS', 'FAIL'] },
      notes: { type: String },
      decidedBy: { type: String },
      decidedByRole: { type: String, enum: ['seller', 'admin'] },
      decidedAt: { type: Date }
    }
  },
  { timestamps: true }
);

export const Return = model<TRMARequest>('Return', returnSchema, 'returns');