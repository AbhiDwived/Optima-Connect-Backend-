import { Types } from 'mongoose';
import { TShipmentStatus } from '../fulfillment/shipment.interface';

/**
 * Return Merchandise Authorization (RMA) request contract:
 * Captures customer return and exchange requests, tracking the entire reverse logistics
 * lifecycle from initial submission, merchant/admin review, Shiprocket reverse pickup,
 * warehouse quality check (QC), through to payment gateway refund or exchange fulfillment.
 */
export interface TRMARequest {
  _id?: string;
  /** Reference to the original customer checkout order */
  orderId: string;
  /** Customer user ID who initiated the return request */
  userId: string;
  /** Merchant ID owning the items being returned (enforces single-vendor RMA isolation) */
  sellerId: Types.ObjectId | string;

  /** Distinction between refund requests ('RETURN') and replacement requests ('EXCHANGE') */
  requestType: 'RETURN' | 'EXCHANGE';
  /** Line items requested for return, constrained by original purchased quantities */
  items: Array<{
    productId: string;
    quantity: number;
    reason: string;
    condition?: string;
  }>;

  /** Replacement product attributes for exchange requests */
  exchangeDetails?: {
    requestedColor?: string;
    requestedSize?: string;
    note?: string;
  };
  /** Customer-selected return reason code */
  reason: string;
  /** Detailed customer explanation of the issue (e.g. damaged, wrong size, defective) */
  description?: string;
  /** Uploaded photo evidence URLs substantiating defect or damage claims */
  photos?: string[];

  /**
   * RMA Lifecycle State Machine:
   * - PENDING_SELLER_REVIEW: Awaiting initial merchant approval or rejection.
   * - APPROVED: Request accepted; reverse pickup scheduling initiated.
   * - REJECTED: Request denied by seller or administrator.
   * - PENDING_ADMIN_REVIEW: Escalated dispute awaiting administrative mediation.
   * - AWAITING_RECEIPT: Reverse courier in transit carrying goods from buyer to seller.
   * - QC_PENDING: Goods arrived at seller warehouse; physical inspection required.
   * - QC_REJECTED: Goods failed physical inspection (e.g., used, missing tags, altered).
   * - REFUND_PROCESSED: Payment gateway refund dispatched or manual transfer queued.
   * - COMPLETED: Replacement confirmed and delivered for exchange requests.
   */
  status:
    | 'PENDING_SELLER_REVIEW'
    | 'APPROVED'
    | 'REJECTED'
    | 'PENDING_ADMIN_REVIEW'
    | 'AWAITING_RECEIPT'
    | 'QC_PENDING'
    | 'QC_REJECTED'
    | 'REFUND_PROCESSED'
    | 'COMPLETED';
  /** Merchant decision details and feedback */
  sellerResponse?: {
    decision: 'APPROVED' | 'REJECTED' | 'MORE_INFO_REQUIRED';
    message?: string;
    respondedAt: Date;
  };
  /** Administrator arbitration override details */
  adminOverride?: {
    decision: 'APPROVED' | 'REJECTED';
    message?: string;
    overriddenBy: string;
    overriddenAt: Date;
  };
  /** Financial refund audit trail */
  refundDetails?: {
    amount: number;
    method: 'WALLET' | 'ORIGINAL_PAYMENT';
    processedAt?: Date;
    transactionId?: string;
  };
  /** Reverse courier integration identifiers (Shiprocket) */
  shiprocketReturnOrderId?: number;
  shiprocketReturnShipmentId?: number;
  reversePickupAwb?: string;
  shiprocketReturnResponse?: unknown;
  shiprocketReturnError?: unknown;

  /** Real-time reverse shipment tracking status and checkpoint event history */
  reverseShipmentStatus?: TShipmentStatus;
  reverseTrackingEvents?: Array<{
    status: string;
    rawStatus?: string;
    location?: string;
    remark?: string;
    receivedAt: Date;
  }>;

  /** Warehouse quality check (QC) verdict upon item receipt */
  qcDecision?: {
    decision: 'PASS' | 'FAIL';
    notes?: string;
    decidedBy: string;
    decidedByRole: 'seller' | 'admin';
    decidedAt: Date;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Standard API response envelope for return & exchange operations.
 */
export interface TRMAResponse {
  success: boolean;
  message: string;
  data?: TRMARequest;
}