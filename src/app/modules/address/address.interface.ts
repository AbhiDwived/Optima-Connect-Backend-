/**
 * Address data for user shipping and billing.
 * Stores delivery address and optional GSTIN/PAN for business tax invoices.
 */
export type TAddress = {
  userId: string;
  name: string;
  phone: string;
  pincode: string;
  locality: string;
  address: string;
  city: string;
  state: string;
  landmark?: string;
  alternatePhone?: string;
  addressType: 'Home' | 'Work';
  isDefault?: boolean;

  /** Business tax details for GST invoice */
  gstin?: string;
  pan?: string;
};