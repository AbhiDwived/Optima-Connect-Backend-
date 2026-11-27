import { z } from 'zod';

/**
 * Validates individual items submitted in the order payload.
 * 
 * Security rule:
 * - `price` is optional/ignored here because the server resolves true pricing
 *   directly from database records (`resolveServerPrice`) to prevent price-tampering attacks.
 */
const checkoutItemSchema = z.object({
  productId: z.string().min(1, 'productId is required'),
  quantity: z.number({ invalid_type_error: 'quantity must be a number' }).int().min(1, 'quantity must be at least 1'),
  sellerEmail: z.string().min(1).optional(),
  sellerName: z.string().optional(),
  price: z.number().optional(), // ignored server-side (resolveServerPrice), kept optional so it doesn't fail validation
  color: z.string().optional(),
  size: z.string().optional(),
  name: z.string().optional(),
  productImage: z.array(z.string()).optional(),
  innerSlug: z.string().optional(),
  innerSubSlug: z.string().optional(),
}).passthrough();

/**
 * Validates recipient shipping and optional B2B invoicing details.
 * Requires basic contact information and allows optional GSTIN/PAN for business invoices.
 */
const shippingDetailsSchema = z.object({
  fullName: z.string().min(1, 'fullName is required'),
  phone: z.string().min(6, 'A valid phone number is required'),
  email: z.string().email('A valid email is required'),
  address: z.string().min(1, 'address is required'),
  city: z.string().min(1, 'city is required'),
  district: z.string().min(1, 'district is required'),
  country: z.string().min(1, 'country is required'),
  deliveryNote: z.string().optional(),
  pincode: z.string().optional(),
  gstin: z.string().optional(),
  pan: z.string().optional(),
  companyName: z.string().optional(),
  state: z.string().optional(),
}).passthrough();

/**
 * Validates incoming order creation requests.
 * Enforces at least one order line item, supported payment gateways,
 * and optional OTP confirmation for Cash on Delivery.
 */
const createOrderValidationSchema = z.object({
  body: z.object({
    items: z.array(checkoutItemSchema).min(1, 'At least one item is required'),
    shippingDetails: shippingDetailsSchema,
    paymentMethod: z.enum(['cod', 'hdfc'], {
      errorMap: () => ({ message: 'Invalid payment method' }),
    }),
    totalAmount: z.number().min(0).optional(),
    shippingCost: z.number().min(0).optional(),
    grandTotal: z.number().min(0).optional(),
    otp: z.string().optional(),
  }).passthrough(),
});

export const CheckoutValidation = {
  createOrderValidationSchema,
};

