import Product from '../product/product.model';
import Category from '../category/category.model';
import { getGSTRateByHSN } from '../hsn/hsn.service';
import { GSTServices } from '../tax/gst.service';
import type { CheckoutItem } from './checkout.gst.enhanced.service';

/**
 * Calculates Indian Goods and Services Tax (GST) for order checkout items.
 * 
 * Logic flow:
 * 1. Resolves `hsnCode` and `gstRate` hierarchy:
 *    - Uses Product-level GST rate and HSN code first.
 *    - If missing, checks Category-level GST rate and HSN code.
 *    - If still missing, queries HSN master table.
 *    - Defaults to standard 18% if not found anywhere.
 * 2. Compares buyer state and seller state:
 *    - Same state (Intrastate): Splits tax equally into CGST (Central) and SGST (State).
 *    - Different states (Interstate): Charges full tax as IGST (Integrated).
 * 3. Aggregates subtotals and taxes into an overall checkout tax summary.
 */
export const calculateGSTForCheckout = async (
  items: CheckoutItem[], 
  sellerState: string, 
  buyerState: string
) => {
  const preparedItems = [];

  for (const item of items) {
    const product = await Product.findById(item.productId);
    let hsnCode = product?.hsnCode;
    let gstRate = product?.gstRate;

    if (!hsnCode && product?.category) {
      const category = await Category.findOne({ name: product.category });
      hsnCode = category?.hsnCode;
      gstRate = category?.gstRate;
    }

    if (!gstRate && hsnCode) {
      gstRate = await getGSTRateByHSN(hsnCode);
    }

    gstRate = gstRate || 18;
    const subtotal = item.price * item.quantity;

    const gstCalc = await GSTServices.calculateGST(subtotal, buyerState, sellerState, gstRate);

    preparedItems.push({
      ...item,
      hsnCode: hsnCode || '9999',
      gstRate,
      subtotal,
      cgst: gstCalc.cgst,
      sgst: gstCalc.sgst,
      igst: gstCalc.igst,
      totalTax: gstCalc.totalTax,
      totalAmount: gstCalc.totalAmount,
      taxType: gstCalc.taxType
    });
  }

  const summary = preparedItems.reduce((acc, item) => ({
    subtotal: acc.subtotal + item.subtotal,
    totalCGST: acc.totalCGST + item.cgst,
    totalSGST: acc.totalSGST + item.sgst,
    totalIGST: acc.totalIGST + item.igst,
    totalTax: acc.totalTax + item.totalTax,
    grandTotal: acc.grandTotal + item.totalAmount
  }), { subtotal: 0, totalCGST: 0, totalSGST: 0, totalIGST: 0, totalTax: 0, grandTotal: 0 });

  return {
    items: preparedItems,
    summary: {
      ...summary,
      taxType: preparedItems[0]?.taxType || 'INTRASTATE'
    }
  };
};

/**
 * Legacy GST calculation method that only computes flat tax amount per item
 * without differentiating between CGST, SGST, and IGST.
 * Preserved for backward compatibility.
 */
export const calculateGSTForCheckoutLegacy = async (items: CheckoutItem[]) => {
  const updatedItems = [];

  for (const item of items) {
    const product = await Product.findById(item.productId);
    let hsnCode = product?.hsnCode;
    let gstRate = product?.gstRate;

    if (!hsnCode && product?.category) {
      const category = await Category.findOne({ name: product.category });
      hsnCode = category?.hsnCode;
      gstRate = category?.gstRate;
    }

    if (!gstRate && hsnCode) {
      gstRate = await getGSTRateByHSN(hsnCode);
    }

    gstRate = gstRate || 18;
    const taxAmount = (item.price * item.quantity * gstRate) / 100;

    updatedItems.push({
      ...item,
      hsnCode: hsnCode || '9999',
      gstRate,
      taxAmount
    });
  }

  return updatedItems;
};