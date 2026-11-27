/**
 * Interface representing a customer product inquiry or bulk RFQ (Request for Quote).
 * Captures buyer contact details, requested quantities, source attribution, and resolution status.
 */
export interface IInquiry {
  /** Customer or business contact name */
  name: string;

  /** Customer email address for quote notifications */
  email: string;

  /** Customer phone number for direct contact */
  phone: string;

  /** Requested order volume or unit quantity */
  quantity: number;

  /** Optional buyer company name for B2B RFQs */
  companyName?: string;

  /** Optional buyer GST identification number */
  gstin?: string;

  /** Optional buyer notes, specifications, or customization questions */
  message?: string;

  /** Referenced product ID if the inquiry originated from a product page */
  productId?: string;

  /** Snapshot of product name */
  productName?: string;

  /** Snapshot of product category */
  productCategory?: string;

  /** Originating channel for the lead: product page, general RFQ, or WhatsApp click */
  source?: 'product' | 'general' | 'whatsapp';

  /** Processing stage of the customer inquiry */
  status: 'pending' | 'contacted' | 'resolved';

  /** Optional session identifier linking inquiry to customer telemetry journey */
  sessionId?: string;

  /** Timestamp when inquiry was submitted */
  createdAt?: Date;

  /** Timestamp when inquiry was last modified */
  updatedAt?: Date;
}