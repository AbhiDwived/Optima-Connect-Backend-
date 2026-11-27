/**
 * Indian Statutory Goods and Services Tax (GST) & Invoicing Service
 *
 * This service implements the complete tax calculation, compliance auditing,
 * and commercial document rendering infrastructure for Optima Connect.
 *
 * Key Responsibilities:
 * 1. Dual-Tier GST Logic: Differentiates Intra-State supply (CGST 50% + SGST 50%)
 *    from Inter-State supply (IGST 100%) based on normalized seller vs buyer states.
 * 2. Logistics & Service Tax Reverse-Calculation: Reverses embedded taxes on courier
 *    charges (HSN 996519) and platform fees at 18% standard rate.
 * 3. Document Generation: Generates Optima-v6 compliant tax invoices and thermal shipping
 *    labels as high-resolution PDFs using Puppeteer headless Chromium.
 * 4. Machine-Readable Verification: Encodes IRN/invoice metadata into QR codes and generates
 *    Code 39 SVG barcodes for courier automated sortation scanners.
 * 5. Statutory Reporting: Produces monthly tax liabilities and GSTR-1 compliant CSV exports.
 */

import { TaxRegion, Invoice } from "./tax.model";
import { TTaxCalculation, TGSTCalculation } from "./tax.interface";
import { InvoiceOrderData, InvoiceLineItem, GSTLineCalculation } from "./invoice.types";
import type { CheckoutDocument } from "../checkout/checkout.model";
import { getNextInvoiceSequence } from "./invoiceSequence.model";
import fs from "fs";
import path from "path";
import { roundOff } from "../../utils/pricing.utils";
import QRCode from "qrcode";
import { uploadPrivateObjectToS3 } from "../../utils/s3Upload";
import {
  applyStaticInvoiceCompanyDetails,
  INVOICE_COMPANY,
  getInvoiceLogoDataUri,
  getInvoiceSignatureDataUri,
  getInvoiceStampDataUri,
  getInvoiceTemplateVersion,
} from "./invoiceCompany.constants";

/**
 * Standard Indian State and Union Territory code mapping dictionary.
 */
const INDIAN_STATES: Record<string, string> = {
  "AN": "Andaman and Nicobar Islands",
  "AP": "Andhra Pradesh",
  "AR": "Arunachal Pradesh",
  "AS": "Assam",
  "BR": "Bihar",
  "CH": "Chandigarh",
  "CT": "Chhattisgarh",
  "DN": "Dadra and Nagar Haveli",
  "DD": "Daman and Diu",
  "DL": "Delhi",
  "GA": "Goa",
  "GJ": "Gujarat",
  "HR": "Haryana",
  "HP": "Himachal Pradesh",
  "JK": "Jammu and Kashmir",
  "JH": "Jharkhand",
  "KA": "Karnataka",
  "KL": "Kerala",
  "LD": "Lakshadweep",
  "MP": "Madhya Pradesh",
  "MH": "Maharashtra",
  "MN": "Manipur",
  "ML": "Meghalaya",
  "MZ": "Mizoram",
  "NL": "Nagaland",
  "OR": "Odisha",
  "PY": "Puducherry",
  "PB": "Punjab",
  "RJ": "Rajasthan",
  "SK": "Sikkim",
  "TN": "Tamil Nadu",
  "TG": "Telangana",
  "TR": "Tripura",
  "UP": "Uttar Pradesh",
  "UT": "Uttarakhand",
  "WB": "West Bengal"
};

class GSTService {

  /**
   * Generate an inline Base64 Data URI for a QR code.
   * Embeds invoice verification metadata for digital invoice validation.
   */
  private async generateQRDataUri(text: string): Promise<string> {
    try {
      return await QRCode.toDataURL(text, { width: 120, margin: 1 });
    } catch {
      return '';
    }
  }

  /**
   * Generate an inline vector SVG barcode using the standard Code 39 symbology.
   * Renders high-contrast barcode patterns scanned by warehouse logistics personnel and courier handlers.
   */
  private generateBarcodeSVG(text: string, height: number = 55): string {
    const raw = (text || '').toUpperCase().replace(/[^0-9A-Z\-.$/+% ]/g, '') || '000000';
    const code = `*${raw}*`;
    const map: Record<string, string> = {
      '0': 'nnnwwnwnn', '1': 'wnnnwnnnw', '2': 'nnwnwnnnw', '3': 'wnwnwnnnn', '4': 'nnnwwnnnw',
      '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
      'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw', 'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn',
      'F': 'nnwnwwnnn', 'G': 'nnnwnwnnw', 'H': 'wnnwnwnnn', 'I': 'nnwwnwnnn', 'J': 'nnnwwnwnn',
      'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww', 'O': 'wnnnwnnwn',
      'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn', 'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn',
      'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw', 'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn',
      'Z': 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
      '$': 'nwnwnwnnn', '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn'
    };

    let bars = '';
    let x = 6;

    for (let i = 0; i < code.length; i++) {
      const char = code[i];
      const pattern = map[char] || map['-'];
      for (let j = 0; j < 9; j++) {
        const isBar = j % 2 === 0;
        const isWide = pattern[j] === 'w';
        const width = isWide ? 2.8 : 1.2;
        if (isBar) {
          bars += `<rect x="${x.toFixed(1)}" y="0" width="${width.toFixed(1)}" height="${height}" fill="#000000" />`;
        }
        x += width;
      }
      x += 1.3;
    }

    const totalWidth = x + 6;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth.toFixed(1)} ${height}" width="100%" height="${height}" style="max-height: ${height}px; display: block; margin: 0 auto;">${bars}</svg>`;
  }

  /**
   * Calculate statutory Indian GST on a given subtotal.
   *
   * Supply Rules:
   * - Intra-State (Buyer State === Seller State):
   *     CGST = rate / 2 %
   *     SGST = rate / 2 %
   *     IGST = 0
   * - Inter-State (Buyer State !== Seller State):
   *     CGST = 0
   *     SGST = 0
   *     IGST = rate %
   */
  async calculateGST(
    subtotal: number,
    buyerState: string,
    sellerState: string,
    productGSTRate: number = 18
  ): Promise<TGSTCalculation> {

    const isIntrastate = buyerState === sellerState;

    if (productGSTRate === 0) {
      return {
        subtotal,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalTax: 0,
        totalAmount: subtotal,
        taxType: isIntrastate ? "INTRASTATE" : "INTERSTATE"
      };
    }

    if (isIntrastate) {
      const cgst = (subtotal * productGSTRate) / 200; 
      const sgst = (subtotal * productGSTRate) / 200; 

      return {
        subtotal,
        cgst,
        sgst,
        igst: 0,
        totalTax: cgst + sgst,
        totalAmount: subtotal + cgst + sgst,
        taxType: "INTRASTATE"
      };
    } else {
      const igst = (subtotal * productGSTRate) / 100;

      return {
        subtotal,
        cgst: 0,
        sgst: 0,
        igst,
        totalTax: igst,
        totalAmount: subtotal + igst,
        taxType: "INTERSTATE"
      };
    }
  }

  /**
   * Calculate item-level GST including discount deduction.
   * Automatically resolves applicable GST rate from product category or HSN if not explicitly provided.
   */
  calculateItemGST(item: InvoiceLineItem, isIntrastate: boolean): GSTLineCalculation {
    const itemGstRate = item.gstRate || this.getTaxRateByCategory(item.category || item.hsn || item.hsnCode);
    const grossAmount = item.grossAmount || ((item.finalPrice || item.price) * item.quantity);
    const discount = item.discount || 0;

    const taxableValue = item.taxableValue ?? (grossAmount - discount);

    if (itemGstRate === 0) {
      return {
        cgst: 0,
        sgst: 0,
        igst: 0,
        taxableValue,
        totalAmount: taxableValue
      };
    }

    const gstAmount = (taxableValue * itemGstRate) / 100;
    if (isIntrastate) {
      return {
        cgst: gstAmount / 2,
        sgst: gstAmount / 2,
        igst: 0,
        taxableValue,
        totalAmount: taxableValue + gstAmount
      };
    } else {
      return {
        cgst: 0,
        sgst: 0,
        igst: gstAmount,
        taxableValue,
        totalAmount: taxableValue + gstAmount
      };
    }
  }

  /**
   * Calculate reverse GST on delivery/shipping charges (HSN 996519 at standard 18%).
   * Since customer delivery fees are inclusive of GST, reverses the base taxable value:
   * Taxable = Delivery / 1.18.
   */
  calculateDeliveryCharges(deliveryCharges: number, isIntrastate: boolean, isTaxableBase: boolean = true): GSTLineCalculation {
    if (deliveryCharges <= 0) return { cgst: 0, sgst: 0, igst: 0, taxableValue: 0, totalAmount: 0 };

    const taxableValue = isTaxableBase ? deliveryCharges : deliveryCharges / 1.18;
    const taxAmount = taxableValue * 0.18;
    const totalAmount = isTaxableBase ? deliveryCharges + taxAmount : deliveryCharges;

    if (isIntrastate) {
      return {
        cgst: Number((taxAmount / 2).toFixed(2)),
        sgst: Number((taxAmount / 2).toFixed(2)),
        igst: 0,
        taxableValue: Number(taxableValue.toFixed(2)),
        totalAmount: Number(totalAmount.toFixed(2))
      };
    } else {
      return {
        cgst: 0,
        sgst: 0,
        igst: Number(taxAmount.toFixed(2)),
        taxableValue: Number(taxableValue.toFixed(2)),
        totalAmount: Number(totalAmount.toFixed(2))
      };
    }
  }

  /**
   * Calculate reverse GST on platform convenience fees at standard 18%.
   */
  calculatePlatformFee(platformFee: number, isIntrastate: boolean): GSTLineCalculation {
    if (platformFee <= 0) return { cgst: 0, sgst: 0, igst: 0, taxableValue: 0, totalAmount: 0 };

    const taxableValue = platformFee / 1.18;
    const taxAmount = taxableValue * 0.18;

    if (isIntrastate) {
      return {
        cgst: taxAmount / 2,
        sgst: taxAmount / 2,
        igst: 0,
        taxableValue,
        totalAmount: platformFee
      };
    } else {
      return {
        cgst: 0,
        sgst: 0,
        igst: taxAmount,
        taxableValue,
        totalAmount: platformFee
      };
    }
  }

  /**
   * Compute composite order totals including merchandise items, delivery fees, and platform charges.
   * Automatically normalizes buyer and seller state locations to establish intra-state vs inter-state status.
   */
  calculateOrderTotals(orderData: InvoiceOrderData): {
    totalTaxableValue: number;
    totalCgst: number;
    totalSgst: number;
    totalIgst: number;
    totalTax: number;
    grandTotal: number;
    isIntrastate: boolean;
  } {
    const buyerState = this.normalizeState(orderData.buyerState || orderData.buyer?.state || '');
    const sellerState = this.normalizeState(orderData.sellerState || orderData.seller?.state || '');
    const isIntrastate = buyerState === sellerState;

    let totalCgst = 0, totalSgst = 0, totalIgst = 0;
    let totalTaxableValue = 0;

    orderData.items.forEach((item) => {
      const itemCalc = this.calculateItemGST(item, isIntrastate);
      totalTaxableValue += itemCalc.taxableValue;
      totalCgst += itemCalc.cgst;
      totalSgst += itemCalc.sgst;
      totalIgst += itemCalc.igst;
    });

    const totalDelivery = (orderData.deliveryCharges || 0) + (orderData.shippingCharges || 0) + (orderData.deliveryFee || 0);
    if (totalDelivery > 0) {
      const deliveryCalc = this.calculateDeliveryCharges(totalDelivery, isIntrastate, true);
      totalTaxableValue += deliveryCalc.taxableValue;
      totalCgst += deliveryCalc.cgst;
      totalSgst += deliveryCalc.sgst;
      totalIgst += deliveryCalc.igst;
    }

    const totalTax = totalCgst + totalSgst + totalIgst;
    const grandTotal = roundOff(totalTaxableValue + totalTax + (orderData.platformFee || 0));

    return {
      totalTaxableValue,
      totalCgst,
      totalSgst,
      totalIgst,
      totalTax,
      grandTotal,
      isIntrastate
    };
  }

  /**
   * Legacy tax calculation method querying pre-configured TaxRegion records.
   * Returns tax breakdown with central, state, or integrated tax components.
   */
  async calculateTaxWithRegion(subtotal: number, regionCode: string): Promise<TTaxCalculation> {
    const region = await TaxRegion.findOne({ regionCode, isActive: true });
    if (!region) {

      return {
        subtotal,
        taxAmount: (subtotal * 18) / 100,
        totalAmount: subtotal + (subtotal * 18) / 100,
        taxBreakdown: {
          totalTax: (subtotal * 18) / 100
        }
      };
    }

    const taxAmount = (subtotal * region.taxRate) / 100;
    const centralTax = region.centralTax ? (subtotal * region.centralTax) / 100 : 0;
    const stateTax = region.stateTax ? (subtotal * region.stateTax) / 100 : 0;
    const integratedTax = region.integratedTax ? (subtotal * region.integratedTax) / 100 : 0;

    return {
      subtotal,
      taxAmount,
      totalAmount: subtotal + taxAmount,
      taxBreakdown: {
        centralTax,
        stateTax,
        integratedTax,
        totalTax: taxAmount
      },
      taxType: centralTax > 0 && stateTax > 0 ? "INTRASTATE" : "INTERSTATE"
    };
  }

  /**
   * Generate an official, legally compliant Indian B2B/B2C GST Tax Invoice PDF.
   *
   * Workflow:
   * 1. Blocks cancelled orders to prevent statutory invoice inflation.
   * 2. Allocates sequential invoice number from atomic financial year counter (e.g. 'OCPL/ONLINE/01/2026-27').
   * 3. Injects Optima Connect corporate credentials (GSTIN, PAN, CIN, legal address).
   * 4. Renders pixel-perfect HTML/CSS invoice layout with QR code and Code 39 barcode via Puppeteer.
   * 5. Persists invoice document in MongoDB with snapshot of items, taxes, and multi-vendor seller emails.
   *
   * @param orderData Full order details including items, buyer address, seller details, delivery charges
   * @returns S3 object key of the generated invoice PDF (private bucket, no public URL)
   */
  async generateGSTInvoice(orderData: InvoiceOrderData): Promise<string> {
    if (orderData.status && (orderData.status.toLowerCase() === 'canceled' || orderData.status.toLowerCase() === 'cancelled')) {
      throw new Error("Tax invoice cannot be generated for a canceled order");
    }

    const invoiceDate = orderData.invoiceDate
      ? new Date(orderData.invoiceDate)
      : (orderData.orderDate
        ? new Date(orderData.orderDate)
        : (orderData.createdAt ? new Date(orderData.createdAt) : new Date()));

    let invoiceNumber = orderData.invoiceNumber;
    if (!invoiceNumber) {
      const seqResult = await getNextInvoiceSequence('OCPL/ONLINE', invoiceDate);
      invoiceNumber = seqResult.invoiceNumber;
      orderData.invoiceNumber = invoiceNumber;
    }

    orderData.invoiceDate = invoiceDate;
    if (!orderData.dispatchDate) {
      orderData.dispatchDate = invoiceDate;
    }

    const safeFilename = invoiceNumber.replace(/[/\\:]/g, '_');
    const s3Key = `invoices/${safeFilename}.pdf`;

    applyStaticInvoiceCompanyDetails(orderData);

    let page;
    try {
      // Lazy require (not a top-level import): puppeteer-core's ESM internals crash Jest's
      // CommonJS runtime if loaded eagerly at module-evaluation time. Deferring to call time
      // keeps it out of the require graph for tests that never invoke PDF generation.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const PuppeteerService = require('../../services/puppeteer.service').default;
      page = await PuppeteerService.createPage();

      const htmlContent = await this.generateInvoiceHTML(orderData, invoiceNumber);

      await page.setContent(htmlContent, { waitUntil: 'domcontentloaded' });
      const pdfBytes = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '5mm', right: '5mm', bottom: '5mm', left: '5mm' },
        preferCSSPageSize: true,
        displayHeaderFooter: false
      });

      await uploadPrivateObjectToS3(Buffer.from(pdfBytes), s3Key, 'application/pdf');

      const sellerEmails = [
        ...new Set(
          (orderData.items || [])
            .map((item) => item.sellerEmail)
            .filter((email: unknown): email is string => Boolean(email))
        ),
      ];
      if (sellerEmails.length === 0 && orderData.sellerId) {
        sellerEmails.push(orderData.sellerId);
      }

      await Invoice.create({
        invoiceNumber,
        orderId: orderData.orderId,
        sellerId: orderData.sellerId,
        sellerEmails,
        buyerId: orderData.buyerId,
        invoiceDate,
        dispatchDate: orderData.dispatchDate ? new Date(orderData.dispatchDate) : invoiceDate,
        dueDate: new Date(invoiceDate.getTime() + 30 * 24 * 60 * 60 * 1000),
        items: (orderData.items || []).map((item) => ({
          productId: item.productId,
          name: item.name || 'Product',
          quantity: item.quantity,
          price: item.price,
          taxRate: item.gstRate || item.taxRate || 18,
          taxAmount: item.taxAmount || 0,
          total: item.total || (item.price * item.quantity),
          sellerEmail: item.sellerEmail || undefined
        })),
        subtotal: orderData.subtotal,
        totalTax: orderData.totalTax,
        grandTotal: orderData.grandTotal,
        taxRegion: orderData.taxRegion || "IN",
        pdfPath: s3Key,
        templateVersion: getInvoiceTemplateVersion(),
      });

      return s3Key;

    } catch (pdfError: unknown) {
      throw new Error(`PDF generation failed: ${(pdfError as Error).message}`);
    } finally {
      if (page) {
        await page.close();
      }
    }
  }

  /**
   * Generate an official parcel dispatch shipping label PDF for order fulfillment.
   * Renders courier barcodes, recipient shipping addresses, return addresses, and item summaries.
   *
   * @param orderData Order fulfillment details
   * @returns S3 object key of the generated shipping label PDF (private bucket, no public URL)
   */
  async generateShippingLabel(orderData: InvoiceOrderData): Promise<string> {
    const labelNumber = `LABEL-${orderData.orderId.slice(-12)}`;
    const s3Key = `labels/${labelNumber}.pdf`;

    applyStaticInvoiceCompanyDetails(orderData);

    let page;
    try {
      // Lazy require (not a top-level import): puppeteer-core's ESM internals crash Jest's
      // CommonJS runtime if loaded eagerly at module-evaluation time. Deferring to call time
      // keeps it out of the require graph for tests that never invoke PDF generation.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const PuppeteerService = require('../../services/puppeteer.service').default;
      page = await PuppeteerService.createPage();

      const htmlContent = await this.generateShippingLabelHTML(orderData, labelNumber);

      await page.setContent(htmlContent, { waitUntil: 'domcontentloaded' });
      const pdfBytes = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '8mm', right: '8mm', bottom: '8mm', left: '8mm' },
        preferCSSPageSize: true,
        displayHeaderFooter: false
      });

      await uploadPrivateObjectToS3(Buffer.from(pdfBytes), s3Key, 'application/pdf');

      return s3Key;
    } catch (pdfError: unknown) {
      throw new Error(`Shipping Label PDF generation failed: ${(pdfError as Error).message}`);
    } finally {
      if (page) {
        await page.close();
      }
    }
  }

  /**
   * Render HTML string for the parcel shipping label.
   * Embeds vector Code 39 barcode, tracking QR code, and package handling instructions.
   */
  async generateShippingLabelHTML(orderData: InvoiceOrderData, labelNumber: string): Promise<string> {
    const trackingUrl = `${orderData.frontendUrl || 'https://www.optimaconnect.in'}/order-history`;
    const qrDataUri = await this.generateQRDataUri(trackingUrl);

    const buyerState = this.normalizeState(orderData.buyerState || orderData.buyer?.state || '');
    const sellerState = this.normalizeState(orderData.sellerState || orderData.seller?.state || orderData.seller?.brand?.address?.state || '');
    const isIntrastate = buyerState === sellerState;
    const shipFrom = orderData.actualSeller;

    const rawPaymentMethod = (orderData.paymentMethod || '').toString().toLowerCase().trim();
    const isCod = rawPaymentMethod === 'cod' || rawPaymentMethod === 'cash on delivery' || rawPaymentMethod === 'cash_on_delivery';
    const isPrepaid = !isCod;

    const subtotal = orderData.subtotal || orderData.totalAmount || orderData.items.reduce((sum: number, item) => sum + (item.price * item.quantity), 0);
    const deliveryCharges = orderData.deliveryCharges || orderData.deliveryFee || orderData.shippingFee || 0;
    const grandTotal = roundOff(orderData.grandTotal || (subtotal + deliveryCharges));
    const totalDiscount = orderData.totalDiscount || orderData.discount || 0;

    const rawShippingDate = orderData.dispatchDate || orderData.orderDate || orderData.createdAt || new Date();
    const shippingDateObj = new Date(rawShippingDate);
    const formattedShippingDate = isNaN(shippingDateObj.getTime())
      ? new Date().toLocaleDateString('en-GB')
      : shippingDateObj.toLocaleDateString('en-GB');

    const totalQuantity = (orderData.items || []).reduce((sum: number, item) => sum + (Number(item.quantity) || 1), 0);
    const totalItemsCount = (orderData.items || []).length;
    const calculatedTotalTax = (orderData.items || []).reduce((sum: number, item) => sum + (Number(item.taxAmount) || 0), 0);
    const effectiveTotalTax = orderData.totalTax ?? calculatedTotalTax;

    const buyerPincode = orderData.buyerPincode ||
      orderData.shippingDetails?.pincode ||
      orderData.shippingAddress?.pincode ||
      (orderData.buyerAddress ? (orderData.buyerAddress.match(/\b\d{6}\b/) ? orderData.buyerAddress.match(/\b\d{6}\b/)![0] : '') : '') ||
      (orderData.shippingDetails?.address ? (orderData.shippingDetails.address.match(/\b\d{6}\b/) ? orderData.shippingDetails.address.match(/\b\d{6}\b/)![0] : '') : '') ||
      '000000';

    const buyerCity = orderData.buyerCity || orderData.shippingDetails?.city || orderData.shippingAddress?.city || 'City';
    const buyerStateDisplay = INDIAN_STATES[buyerState] || orderData.buyerState || orderData.shippingDetails?.state || 'State';
    const buyerCityStatePin = `${buyerCity}, ${buyerStateDisplay} - <strong>${buyerPincode}</strong>`;

    const sellerPincode = shipFrom?.pincode || shipFrom?.postalCode || INVOICE_COMPANY.pincode;
    const sellerCity = shipFrom?.city || INVOICE_COMPANY.city;
    const sellerStateDisplay = shipFrom?.state || INVOICE_COMPANY.state;
    const sellerCityStatePin = [sellerCity, sellerStateDisplay].filter(Boolean).join(', ') + (sellerPincode ? ` - ${sellerPincode}` : '');

    return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8" />
      <title>Shipping Label - ${orderData.orderId}</title>
      <style>
        @page {
          size: A4 portrait;
          margin: 6mm 8mm;
        }
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        html, body {
          margin: 0;
          padding: 0;
          background: #ffffff;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          font-size: 11.5px;
          line-height: 1.35;
          color: #111827;
        }
        @media screen {
          body {
            background-color: #f1f5f9;
            padding: 24px 12px;
            display: flex;
            justify-content: center;
          }
          .label-page {
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.12);
          }
        }
        @media print {
          body {
            background: #ffffff;
            padding: 0;
          }
          .cut-guide {
            margin-bottom: 4px;
          }
        }
        .label-page {
          width: 100%;
          max-width: 194mm;
          margin: 0 auto;
          background: #ffffff;
          page-break-inside: avoid;
          break-inside: avoid;
        }
        .cut-guide {
          text-align: center;
          font-size: 9.5px;
          font-weight: 800;
          color: #4b5563;
          letter-spacing: 1px;
          margin-bottom: 6px;
          text-transform: uppercase;
          border-bottom: 1.5px dashed #9ca3af;
          padding-bottom: 4px;
        }
        .label-box {
          border: 2px solid #000000;
          border-radius: 4px;
          background: #ffffff;
          overflow: hidden;
        }
        .header-grid {
          display: grid;
          grid-template-columns: 1fr 220px;
          border-bottom: 2px solid #000000;
          background: #ffffff;
        }
        .brand-section {
          padding: 8px 14px;
          border-right: 2px solid #000000;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        .brand-title {
          font-size: 16px;
          font-weight: 900;
          letter-spacing: -0.3px;
          color: #000000;
          line-height: 1.1;
        }
        .brand-subtitle {
          font-size: 9px;
          font-weight: 700;
          color: #4b5563;
          margin-top: 2px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .header-meta {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 4px;
          font-size: 11px;
          color: #1f2937;
        }
        .order-tag {
          font-weight: 800;
          color: #000000;
        }
        .courier-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 9.5px;
          font-weight: 700;
          color: #111827;
          background: #f3f4f6;
          padding: 1px 6px;
          border-radius: 3px;
          border: 1px solid #d1d5db;
        }
        .routing-hub {
          padding: 8px 12px;
          text-align: center;
          background: #f8fafc;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
        }
        .hub-title {
          font-size: 9px;
          font-weight: 900;
          color: #475569;
          text-transform: uppercase;
          letter-spacing: 0.8px;
        }
        .hub-pincode {
          font-size: 24px;
          font-weight: 900;
          color: #000000;
          line-height: 1.1;
          margin: 1px 0;
          letter-spacing: 1.5px;
        }
        .hub-city {
          font-size: 10px;
          font-weight: 700;
          color: #0f172a;
          text-transform: uppercase;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 190px;
        }
        .payment-banner {
          padding: 6px 14px;
          border-bottom: 2px solid #000000;
          text-align: center;
        }
        .payment-banner-prepaid {
          background-color: #ecfdf5;
          color: #065f46;
        }
        .payment-banner-cod {
          background-color: #fef3c7;
          color: #78350f;
        }
        .payment-main-text {
          font-size: 12px;
          font-weight: 900;
          letter-spacing: 0.5px;
          text-transform: uppercase;
        }
        .payment-sub-text {
          font-size: 10px;
          font-weight: 700;
          margin-top: 1px;
        }
        /* Row 1: Left Aligned - DELIVER TO (CUSTOMER / CONSIGNEE) - LARGE FONT */
        .row-deliver-to {
          padding: 16px 22px;
          border-bottom: 2.5px solid #000000;
          background: #ffffff;
          text-align: left;
        }
        .address-heading-deliver {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 2px solid #000000;
          padding-bottom: 6px;
          margin-bottom: 12px;
        }
        .address-heading-deliver .heading-text {
          font-size: 15px;
          font-weight: 900;
          color: #000000;
          text-transform: uppercase;
          letter-spacing: 0.8px;
        }
        .address-heading-deliver .destination-tag {
          font-size: 12px;
          font-weight: 900;
          background: #000000;
          color: #ffffff;
          padding: 3px 10px;
          border-radius: 4px;
          letter-spacing: 0.8px;
        }
        .customer-name {
          font-size: 24px;
          font-weight: 900;
          color: #000000;
          line-height: 1.25;
          margin-bottom: 6px;
        }
        .company-tag, .gstin-tag {
          font-size: 13px;
          font-weight: 700;
          color: #374151;
          margin-bottom: 4px;
        }
        .customer-address {
          font-size: 16px;
          font-weight: 600;
          color: #111827;
          line-height: 1.45;
          margin-bottom: 6px;
        }
        .customer-address-city {
          font-size: 18px;
          font-weight: 900;
          color: #000000;
          line-height: 1.35;
          margin-bottom: 10px;
        }
        .customer-phone-wrap {
          margin-top: 6px;
        }
        .customer-phone-pill {
          display: inline-block;
          background: #000000;
          color: #ffffff;
          padding: 6px 14px;
          border-radius: 5px;
          font-weight: 900;
          font-size: 16px;
          letter-spacing: 0.5px;
        }

        /* Row 2: Right Aligned - RETURN TO (RTO / SHIPPER) - LARGE / FULL-WIDTH FONT */
        .row-return-to {
          padding: 16px 22px;
          background: #fafafa;
          border-bottom: 2.5px solid #000000;
          text-align: right;
        }
        .return-to-content {
          width: 100%;
          text-align: right;
        }
        .address-heading-rto {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 2px solid #000000;
          padding-bottom: 6px;
          margin-bottom: 12px;
          width: 100%;
        }
        .address-heading-rto .origin-tag {
          font-size: 12px;
          font-weight: 900;
          background: #000000;
          color: #ffffff;
          padding: 3px 10px;
          border-radius: 4px;
          letter-spacing: 0.8px;
        }
        .address-heading-rto .heading-text {
          font-size: 15px;
          font-weight: 900;
          color: #000000;
          text-transform: uppercase;
          letter-spacing: 0.8px;
        }
        .rto-name {
          font-size: 22px;
          font-weight: 900;
          color: #000000;
          line-height: 1.25;
          margin-bottom: 4px;
        }
        .rto-cin {
          font-size: 13.5px;
          font-weight: 700;
          color: #374151;
          margin-bottom: 3px;
          letter-spacing: 0.3px;
        }
        .rto-gstin {
          font-size: 14.5px;
          font-weight: 800;
          color: #111827;
          margin-bottom: 6px;
          letter-spacing: 0.3px;
        }
        .rto-address {
          font-size: 16px;
          font-weight: 600;
          color: #111827;
          line-height: 1.45;
          margin-bottom: 6px;
        }
        .rto-phone {
          font-size: 16px;
          font-weight: 900;
          color: #000000;
          margin-top: 6px;
          letter-spacing: 0.3px;
        }
        .items-section {
          border-bottom: 2px solid #000000;
          background: #ffffff;
        }
        .section-tag {
          background: #111827;
          color: #ffffff;
          font-size: 10px;
          font-weight: 800;
          padding: 4px 12px;
          letter-spacing: 0.8px;
          text-transform: uppercase;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .manifest-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 11px;
        }
        .manifest-table th {
          background: #f3f4f6;
          border-bottom: 1.5px solid #000000;
          border-right: 1px solid #d1d5db;
          padding: 5px 8px;
          font-weight: 800;
          color: #111827;
          text-transform: uppercase;
          font-size: 9.5px;
          letter-spacing: 0.4px;
        }
        .manifest-table th:last-child {
          border-right: none;
        }
        .manifest-table td {
          border-bottom: 1px solid #e5e7eb;
          border-right: 1px solid #e5e7eb;
          padding: 6px 8px;
          vertical-align: middle;
          line-height: 1.35;
        }
        .manifest-table td:last-child {
          border-right: none;
        }
        .manifest-table tr:last-child td {
          border-bottom: none;
        }
        .product-title {
          font-weight: 700;
          color: #000000;
          font-size: 11px;
          line-height: 1.3;
        }
        .summary-grid {
          display: grid;
          grid-template-columns: 1fr 220px;
          border-bottom: 2px solid #000000;
          background: #f8fafc;
          padding: 7px 14px;
          align-items: center;
        }
        .summary-left {
          font-size: 10px;
          color: #334155;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .summary-stat strong {
          color: #000000;
        }
        .summary-right {
          display: flex;
          flex-direction: column;
          gap: 2px;
          font-size: 10.5px;
        }
        .summary-line {
          display: flex;
          justify-content: space-between;
          color: #475569;
        }
        .summary-line.discount {
          color: #dc2626;
          font-weight: 600;
        }
        .summary-line.total {
          border-top: 1.5px solid #000000;
          margin-top: 2px;
          padding-top: 2px;
          font-size: 12px;
          font-weight: 900;
          color: #000000;
        }
        .footer-strip {
          display: grid;
          grid-template-columns: 1fr 65px;
          padding: 7px 14px;
          align-items: center;
          background: #ffffff;
        }
        .instructions {
          font-size: 9px;
          color: #4b5563;
          line-height: 1.35;
        }
        .qr-box {
          text-align: right;
        }
        .qr-box img {
          width: 50px;
          height: 50px;
          display: block;
          margin-left: auto;
        }
      </style>
    </head>
    <body>
      <div class="label-page">
        <div class="cut-guide">✂️ FOLD OR CUT ALONG THIS LINE TO AFFIX TO PACKAGE / DELIVERY BOX ✂️</div>

        <div class="label-box">
          <!-- Top Header: Logo + Routing Hub -->
          <div class="header-grid">
            <div class="brand-section">
              <div class="brand-title">${INVOICE_COMPANY.legalName}</div>
              <div class="brand-subtitle">Official Logistics & Parcel Delivery Label</div>
              <div class="header-meta">
                <span class="order-tag">Order ID: <strong>#${orderData.orderId}</strong></span>
                <span>&bull;</span>
                <span>Date: <strong>${formattedShippingDate}</strong></span>
                ${orderData.courierName && !orderData.courierName.toLowerCase().includes('ekart') ? `
                  <span>&bull;</span>
                  <span class="courier-badge">Courier: <strong>${orderData.courierName}</strong></span>
                ` : ''}
              </div>
            </div>
            <div class="routing-hub">
              <div class="hub-title">DESTINATION PIN</div>
              <div class="hub-pincode">${buyerPincode}</div>
              <div class="hub-city">${buyerCity}, ${buyerStateDisplay}</div>
            </div>
          </div>

          <!-- High-Visibility Payment Badge -->
          <div class="payment-banner ${isPrepaid ? 'payment-banner-prepaid' : 'payment-banner-cod'}">
            <div class="payment-main-text">
              ${isPrepaid ? '🟢 PREPAID SHIPMENT — DO NOT COLLECT CASH' : '⚠️ CASH ON DELIVERY (COD)'}
            </div>
            <div class="payment-sub-text">
              ${isPrepaid ? `Payment Verified Online | Total Collectable: ₹0.00 | Declared Value: ₹${grandTotal.toFixed(2)}` : `COLLECT CASH FROM CUSTOMER: ₹${grandTotal.toFixed(2)}`}
            </div>
          </div>

          <!-- Row 1: Left Aligned - DELIVER TO (CUSTOMER / CONSIGNEE) - LARGE FONT -->
          <div class="row-deliver-to">
            <div class="address-heading-deliver">
              <span class="heading-text">DELIVER TO (CUSTOMER / CONSIGNEE)</span>
              <span class="destination-tag">DESTINATION</span>
            </div>
            <div class="customer-name">${orderData.buyerName || 'Customer'}</div>
            ${orderData.buyerCompanyName ? `<div class="company-tag"><strong>Company:</strong> ${orderData.buyerCompanyName}</div>` : ''}
            ${orderData.buyerGstin ? `<div class="gstin-tag"><strong>Buyer GSTIN:</strong> ${orderData.buyerGstin}</div>` : ''}
            <div class="customer-address">${orderData.buyerAddress || 'Address on file'}</div>
            <div class="customer-address-city">${buyerCityStatePin}</div>
            <div class="customer-phone-wrap">
              <span class="customer-phone-pill">📞 Contact: ${orderData.buyerPhone || 'N/A'}</span>
            </div>
          </div>

          <!-- Row 2: Right Aligned - RETURN TO (RTO / SHIPPER) - MEDIUM FONT -->
          <div class="row-return-to">
            <div class="return-to-content">
              <div class="address-heading-rto">
                <span class="origin-tag">ORIGIN</span>
                <span class="heading-text">RETURN TO (RTO / SHIPPER)</span>
              </div>
              <div class="rto-name">${shipFrom?.name || 'OptimaConnect'}</div>
              <div class="rto-cin">CIN : U47912UP2023PTC193933</div>
              <div class="rto-gstin">GSTIN: ${shipFrom?.gstin || '09AAECO2485N1ZU'}</div>
              <div class="rto-address">
                ${shipFrom?.address ? `${shipFrom.address}<br />${sellerCityStatePin}` : `Plot no. 11, Kharsa No. 921,Mohan Nagar,<br />New Karhera Colony,<br />Ghaziabad,U.P - 201007`}
              </div>
              <div class="rto-phone">
                Contact: ${shipFrom?.phone || '+91 9818230418'}
              </div>
            </div>
          </div>

          <!-- Parcel Contents Manifest & Proper Product Details -->
          <div class="items-section">
            <div class="section-tag">
              <span>📦 PARCEL CONTENTS & ITEM SPECIFICATIONS (${totalQuantity} Total Units)</span>
              <span>PACKAGE REF: #${orderData.orderId.slice(-8).toUpperCase()}</span>
            </div>
            <table class="manifest-table">
              <thead>
                <tr>
                  <th style="width: 5%; text-align: center;">#</th>
                  <th style="width: 44%;">Item / Product Description</th>
                  <th style="width: 13%; text-align: center;">HSN Code</th>
                  <th style="width: 8%; text-align: center;">Qty</th>
                  <th style="width: 14%; text-align: right;">Unit Price (₹)</th>
                  <th style="width: 6%; text-align: center;">GST %</th>
                  <th style="width: 10%; text-align: right;">Total (₹)</th>
                </tr>
              </thead>
              <tbody>
                ${(orderData.items || []).map((item, index) => {
                  const itemUnitPrice = Number(item.price) || Number(item.finalPrice) || 0;
                  const itemQty = Number(item.quantity) || 1;
                  const itemTotal = Number(item.total) || (itemUnitPrice * itemQty);
                  const itemGstRate = item.gstRate ?? item.taxRate ?? 18;
                  const itemHsnCode = item.hsnCode || item.hsn || item.sacCode || '8518';
                  const itemName = item.name || item.productName || item.title || 'Industrial Product';

                  return `
                    <tr>
                      <td style="text-align: center; font-weight: 700; color: #4b5563;">${index + 1}</td>
                      <td>
                        <div class="product-title">${itemName}</div>
                      </td>
                      <td style="text-align: center; font-family: monospace; font-weight: 600;">${itemHsnCode}</td>
                      <td style="text-align: center; font-weight: 700; font-size: 11px;">${itemQty}</td>
                      <td style="text-align: right;">₹${itemUnitPrice.toFixed(2)}</td>
                      <td style="text-align: center;">${itemGstRate}%</td>
                      <td style="text-align: right; font-weight: 700;">₹${itemTotal.toFixed(2)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <!-- Manifest Financial Summary -->
          <div class="summary-grid">
            <div class="summary-left">
              <div class="summary-stat">Total Package Units: <strong>${totalQuantity} Units</strong> (${totalItemsCount} unique item${totalItemsCount !== 1 ? 's' : ''})</div>
              <div class="summary-stat">Declared Item Value (Excl. Tax): <strong>₹${subtotal.toFixed(2)}</strong></div>
              <div class="summary-stat">Total GST (Tax): <strong>₹${effectiveTotalTax.toFixed(2)}</strong></div>
            </div>
            <div class="summary-right">
              <div class="summary-line">
                <span>Subtotal (Excl. Tax):</span>
                <span>₹${subtotal.toFixed(2)}</span>
              </div>
              ${totalDiscount > 0 ? `
              <div class="summary-line discount">
                <span>Discount:</span>
                <span>-₹${totalDiscount.toFixed(2)}</span>
              </div>` : ''}
              <div class="summary-line">
                <span>Delivery Charges:</span>
                <span>${deliveryCharges > 0 ? `₹${deliveryCharges.toFixed(2)}` : 'FREE'}</span>
              </div>
              <div class="summary-line total">
                <span>Grand Total:</span>
                <span>₹${grandTotal.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <!-- Footer & QR Code -->
          <div class="footer-strip">
            <div class="instructions">
              <div>&bull; If undelivered or rejected, return immediately to the RTO origin address above.</div>
              <div>&bull; For delivery assistance or customer queries: <strong>${INVOICE_COMPANY.phone}</strong> | <strong>${INVOICE_COMPANY.email}</strong></div>
              <div>&bull; Official computer-generated shipment label by Optima Connect Platform. No signature required.</div>
            </div>
            <div class="qr-box">
              ${qrDataUri ? `<img src="${qrDataUri}" alt="QR" />` : ''}
              <span style="font-size: 8px; color: #6b7280; text-align: center; margin-top: 3px; display: block; font-weight: 800;">SCAN TO TRACK</span>
            </div>
          </div>
        </div>
      </div>
    </body>
    </html>
    `;
  }

  /**
   * Render complete, legally compliant Indian B2B/B2C GST Tax Invoice HTML.
   *
   * Features:
   * - Platform Legal Entity (Optima Connect Pvt. Ltd.) header with GSTIN, PAN, and CIN.
   * - Vendor / Sold-By and Billing / Shipping Addresses.
   * - IRN verification QR code and machine-readable invoice barcode.
   * - Detailed HSN line-item grid with gross price, item discount, taxable value, CGST/SGST/IGST breakdown.
   * - Reverse-calculated shipping charges (HSN 996519) and platform fees.
   * - Authorized digital signature and statutory declaration notes.
   *
   * @param orderData Full order dataset including items, taxes, and shipping information
   * @param invoiceNumber Allocated invoice series identifier
   * @returns Complete self-contained HTML document string ready for Puppeteer rendering
   */
  async generateInvoiceHTML(orderData: InvoiceOrderData, invoiceNumber: string): Promise<string> {
    if (orderData.status && (orderData.status.toLowerCase() === 'canceled' || orderData.status.toLowerCase() === 'cancelled')) {
      throw new Error("Tax invoice cannot be generated for a canceled order");
    }

    const qrDataUri = await this.generateQRDataUri(`${orderData.frontendUrl}/invoice/${orderData.orderId}`);

    const rawOrderDate = orderData.orderDate || orderData.createdAt || orderData.invoiceDate || new Date();
    const orderDateObj = new Date(rawOrderDate);
    const formattedOrderDate = isNaN(orderDateObj.getTime())
      ? new Date().toLocaleDateString('en-GB')
      : orderDateObj.toLocaleDateString('en-GB');

    const formattedInvoiceDate = formattedOrderDate;

    const buyerState = this.normalizeState(orderData.buyerState || orderData.buyer?.state || '');
    const sellerState = this.normalizeState(orderData.sellerState || orderData.seller?.state || orderData.seller?.brand?.address?.state || '');

    const isIntrastate = !!(buyerState && sellerState && buyerState === sellerState);

    const shipFrom = orderData.actualSeller;

    const hasGstItems = orderData.items.some((item) => {
      const r = item.gstRate !== undefined ? item.gstRate : 18;
      return r > 0;
    });

    const totalQuantity = orderData.items.reduce((sum: number, item) => sum + item.quantity, 0);
    const originalAmount = orderData.originalAmount || orderData.totalMrp ||
      orderData.items.reduce((sum: number, item) => sum + ((item.originalPrice || item.mrp || item.price) * item.quantity), 0);
    const totalDiscount = orderData.totalDiscount || orderData.discount || Math.max(0, originalAmount - (orderData.subtotal || 0));
    const deliveryCharges = orderData.deliveryCharges || orderData.deliveryFee || orderData.shipping?.deliveryCharges || 0;
    const shippingCost = orderData.shippingCharges || 0;
    const totalDelivery = deliveryCharges + shippingCost;
    const platformFee = orderData.platformFee || 0;

    let preTotalCgst = 0, preTotalSgst = 0, preTotalIgst = 0, preTotalTaxable = 0;
    orderData.items.forEach((item) => {
      const rate = item.gstRate ?? item.taxRate ?? 18;
      const calc = this.calculateItemGST({ ...item, price: item.price, gstRate: rate }, isIntrastate);
      preTotalCgst += calc.cgst;
      preTotalSgst += calc.sgst;
      preTotalIgst += calc.igst;
      preTotalTaxable += calc.taxableValue;
    });

    const deliveryCalc = this.calculateDeliveryCharges(totalDelivery, isIntrastate, true);
    const invoiceTotalTaxable = preTotalTaxable + deliveryCalc.taxableValue;
    const invoiceTotalCgst = preTotalCgst + deliveryCalc.cgst;
    const invoiceTotalSgst = preTotalSgst + deliveryCalc.sgst;
    const invoiceTotalIgst = preTotalIgst + deliveryCalc.igst;
    const invoiceTotalTax = invoiceTotalCgst + invoiceTotalSgst + invoiceTotalIgst;

    const grandTotal = roundOff(orderData.grandTotal ||
      (invoiceTotalTaxable + invoiceTotalTax + platformFee));

    const firstItemGstRate = orderData.items[0]?.gstRate ?? 18;
    const halfRate = (firstItemGstRate / 2).toFixed(1);

    const logoDataUri = getInvoiceLogoDataUri();
    const signatureDataUri = getInvoiceSignatureDataUri();
    const stampDataUri = getInvoiceStampDataUri();

    const rawPaymentMethod = (orderData.paymentMethod || '').toString().toLowerCase().trim();
    const isCod = rawPaymentMethod === 'cod' || rawPaymentMethod === 'cash on delivery' || rawPaymentMethod === 'cash_on_delivery';

    const buyerPincode = orderData.buyerPincode ||
      orderData.shippingDetails?.pincode ||
      orderData.shippingAddress?.pincode ||
      (orderData.buyerAddress ? (orderData.buyerAddress.match(/\b\d{6}\b/) ? orderData.buyerAddress.match(/\b\d{6}\b/)![0] : '') : '') ||
      (orderData.shippingDetails?.address ? (orderData.shippingDetails.address.match(/\b\d{6}\b/) ? orderData.shippingDetails.address.match(/\b\d{6}\b/)![0] : '') : '');

    const buyerCity = orderData.buyerCity || orderData.shippingDetails?.city || orderData.shippingAddress?.city || '';
    const buyerStateDisplay = INDIAN_STATES[buyerState] || orderData.buyerState || orderData.shippingDetails?.state || '';
    const buyerCityStatePin = [buyerCity, buyerStateDisplay].filter(Boolean).join(', ') + (buyerPincode ? ` - ${buyerPincode}` : '');

    const sellerPincode = shipFrom?.pincode || shipFrom?.postalCode || INVOICE_COMPANY.pincode;
    const sellerCity = shipFrom?.city || INVOICE_COMPANY.city;
    const sellerStateDisplay = shipFrom?.state || INVOICE_COMPANY.state;
    const sellerCityStatePin = [sellerCity, sellerStateDisplay].filter(Boolean).join(', ') + (sellerPincode ? ` - ${sellerPincode}` : '');

    return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Tax Invoice - ${invoiceNumber}</title>
      <style>
        @page {
          size: A4 portrait;
          margin: 6mm;
        }
        * {
          box-sizing: border-box;
        }
        html, body {
          margin: 0;
          padding: 0;
          font-family: Arial, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 8px;
          line-height: 1.15;
          color: #000;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        
        @media screen {
          body {
            background-color: #475569;
            padding: 24px 12px;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
          }
          .no-print-toolbar {
            width: 210mm;
            max-width: 100%;
            background: #0f172a;
            color: #ffffff;
            padding: 10px 16px;
            border-radius: 6px;
            margin-bottom: 16px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            box-shadow: 0 4px 10px rgba(0,0,0,0.25);
            font-size: 13px;
          }
          .no-print-toolbar button {
            background: #2563eb;
            color: #ffffff;
            border: none;
            padding: 6px 16px;
            border-radius: 4px;
            font-size: 13px;
            font-weight: 600;
            cursor: pointer;
            box-shadow: 0 2px 4px rgba(0,0,0,0.2);
            transition: background 0.15s ease;
          }
          .no-print-toolbar button:hover {
            background: #1d4ed8;
          }
          .invoice-container {
            width: 210mm;
            max-width: 100%;
            min-height: 297mm;
            background: #ffffff;
            padding: 8mm 10mm;
            box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 8px 10px -6px rgba(0, 0, 0, 0.2);
            border-radius: 3px;
            margin: 0 auto;
          }
        }

        @media print {
          html, body {
            background: transparent !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .no-print, .no-print-toolbar {
            display: none !important;
          }
          .invoice-container {
            width: 100% !important;
            max-width: 100% !important;
            min-height: auto !important;
            padding: 0 !important;
            margin: 0 !important;
            box-shadow: none !important;
            border-radius: 0 !important;
          }
        }

        .invoice-content { border: 1px solid #000; }
        .text-center { text-align: center; }
        .py-2 { padding: 2px 0 1px 0; }
        .text-2xl { font-size: 16px; }
        .font-bold { font-weight: bold; }
        .company-header { padding: 4px; border-bottom: 1px solid #000; }
        .flex { display: flex; }
        .justify-between { justify-content: space-between; }
        .items-start { align-items: flex-start; }
        .company-name { font-size: 14px; font-weight: bold; margin-bottom: 2px; }
        .sold-by { font-size: 10px; font-weight: 500; color: #333; margin-bottom: 2px; }
        .address-label { font-size: 8px; font-weight: 500; margin-bottom: 1px; }
        .address-text { font-size: 8px; margin-bottom: 2px; }
        .company-details { font-size: 8px; margin-bottom: 0px; }
        .text-right { text-align: right; }
        .qr-section { margin-bottom: 4px; }
        .qr-code { border: 1px solid #000; }
        .invoice-number { font-size: 10px; margin-top: 4px; }
        .page-info { font-size: 10px; }
        .invoice-details { padding: 4px; border-bottom: 1px solid #000; }
        .grid { display: grid; }
        .grid-cols-2 { grid-template-columns: 1fr 1fr; }
        .gap-4 { gap: 16px; }
        .addresses-section { display: grid; grid-template-columns: 1fr 1fr 1fr; border-bottom: 1px solid #000; }
        .address-block { padding: 4px; border-right: 1px solid #000; }
        .address-block:last-child { border-right: none; }
        .address-title { font-weight: bold; margin-bottom: 4px; font-size: 10px; }
        .customer-name { font-weight: 600; margin-bottom: 1px; }
        .table-container { overflow-x: auto; }
        .items-table { width: 100%; border-collapse: collapse; }
        .table-header { background: #f5f5f5; }
        .table-cell { border: 1px solid #000; padding: 2px 4px; font-size: 8px; }
        .text-left { text-align: left; }
        .text-center { text-align: center; }
        .product-name { font-weight: 500; margin-bottom: 2px; }
        .tax-info { font-size: 9px; color: #666; }
        .discount-text { color: #dc2626; }
        .total-amount { font-weight: 600; }
        .total-row { background: #f5f5f5; font-weight: bold; }
        .price-breakdown { padding: 8px; border-top: 1px solid #000; }
        .price-details { max-width: 300px; margin-left: auto; }
        .price-title { font-weight: bold; margin-bottom: 8px; font-size: 12px; }
        .price-items { display: flex; flex-direction: column; gap: 4px; }
        .price-item { display: flex; justify-content: space-between; font-size: 10px; padding: 3px 0; }
        .discount-item { color: #dc2626; }
        .subtotal-item { font-weight: 500; border-top: 1px solid #ccc; padding: 6px 0 3px 0; margin-top: 3px; }
        .free-shipping { color: #16a34a; font-weight: 500; }
        .taxable-item { font-weight: 500; background: #f9f9f9; padding: 2px 4px; border-radius: 2px; }
        .grand-total-section { padding: 8px; border-top: 1px solid #000; text-align: right; }
        .grand-total { font-size: 14px; font-weight: bold; }
        .footer-section { padding: 8px; border-top: 1px solid #000; }
        .footer-content { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
        .footer-left { display: flex; flex-direction: column; gap: 8px; }
        .footer-text { font-size: 10px; }
        .footer-right { text-align: right; }
        .company-signature { font-weight: bold; margin-bottom: 8px; }
        .signature-line { margin-bottom: 8px; }
        .signature-text { font-size: 10px; }
        .stamp-sig-wrap { position: relative; width: 110px; height: 120px; margin-left: auto; margin-bottom: 6px; }
        .stamp-image { position: absolute; top: 5px; left: 50%; transform: translateX(-50%); width: 110px; height: 110px; object-fit: contain; z-index: 0; }
        .signature-image { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); max-height: 50px; max-width: 85px; object-fit: contain; z-index: 1; }
        .logo-section { text-align: right; }
        .company-logo { display: block; max-height: 48px; max-width: 140px; width: auto; height: auto; margin-left: auto; object-fit: contain; }
        .thank-you { font-size: 10px; font-weight: 500; margin-top: 4px; }
        .shopping-text { font-size: 8px; }
        .bottom-footer { background: #f5f5f5; padding: 4px; text-align: center; font-size: 10px; }
      </style>
    </head>
    <body>
      <div class="no-print-toolbar">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="font-weight: 700; letter-spacing: 0.3px;">📄 Tax Invoice: ${invoiceNumber}</span>
        </div>
        <div style="display: flex; gap: 10px;">
          <button onclick="window.print()">🖨️ Print / Save as PDF</button>
        </div>
      </div>
      <div class="invoice-container">
        <div class="invoice-content">
          <div class="text-center py-2">
            <h2 class="text-2xl font-bold">TAX INVOICE</h2>
          </div>

          <div class="company-header">
            <div class="flex justify-between items-start">
              <div>
                <h1 class="company-name">${INVOICE_COMPANY.legalName}</h1>
                <p class="sold-by">Sold By: ${INVOICE_COMPANY.soldBy}</p>
                <p class="address-label">Bill-from Address</p>
                <p class="address-text">${INVOICE_COMPANY.billFromAddress}</p>
                <p class="company-details">GSTIN: ${INVOICE_COMPANY.gstin}</p>
                <p class="company-details">PAN: ${INVOICE_COMPANY.pan}</p>
                <p class="company-details">CIN: ${INVOICE_COMPANY.cin}</p>
                <p class="company-details">Contact No.: ${INVOICE_COMPANY.phone}</p>
              </div>
              <div class="text-right">
                <div class="qr-section">
                  ${qrDataUri ? `<img src="${qrDataUri}" alt="Invoice QR Code" class="qr-code" width="60" height="60" />` : ''}
                  <p class="invoice-number">${invoiceNumber}</p>
                </div>
                <p class="page-info">Page 1 of 1</p>
              </div>
            </div>
          </div>

        <div class="invoice-details">
          <div class="flex justify-between">
            <div>
              <p><strong>Tax Invoice Number:</strong> ${invoiceNumber}</p>
              <p><strong>Invoice Date:</strong> ${formattedInvoiceDate}</p>
              <p><strong>Order Number:</strong> ${orderData.orderId}</p>
              <p><strong>Order Date:</strong> ${formattedOrderDate}</p>
            </div>
            <div>
              <p><strong>Is the supply subject to reverse charge:</strong> No</p>
              <p><strong>Nature of transaction:</strong> ${isIntrastate ? 'INTRASTATE' : 'INTERSTATE'}</p>
              <p><strong>Nature Of Supply:</strong> Goods</p>
              <p><strong>Place of Supply:</strong> ${buyerStateDisplay}</p>
              <p><strong>Payment Mode:</strong> ${isCod ? 'Cash on Delivery (COD)' : (orderData.paymentMethod ? `Online / Prepaid (${orderData.paymentMethod.toUpperCase()})` : 'Online / Prepaid')}</p>
            </div>
          </div>
        </div>

        <div class="addresses-section">
          <div class="address-block">
            <h3 class="address-title">Billed To</h3>
            <p class="customer-name">${orderData.buyerName}</p>
            <p>${orderData.buyerAddress}</p>
            <p>${buyerCityStatePin}</p>
            <p>Phone: ${orderData.buyerPhone}</p>
            ${orderData.buyerGstin || orderData.buyer?.gstin ? `<p><strong>GSTIN:</strong> ${orderData.buyerGstin || orderData.buyer?.gstin}</p>` : ''}
          </div>
          <div class="address-block">
            <h3 class="address-title">Shipped From</h3>
            <p class="customer-name">${shipFrom?.name || INVOICE_COMPANY.legalName}</p>
            <p>${shipFrom ? shipFrom.address : INVOICE_COMPANY.billFromAddress}</p>
            <p>${sellerCityStatePin}</p>
            ${shipFrom?.gstin ? `<p><strong>GSTIN:</strong> ${shipFrom.gstin}</p>` : ''}
            <p>Phone: ${shipFrom?.phone || INVOICE_COMPANY.phone}</p>
          </div>
          <div class="address-block">
            <h3 class="address-title">Shipped To</h3>
            <p class="customer-name">${orderData.buyerName}</p>
            <p>${orderData.buyerAddress}</p>
            <p>${buyerCityStatePin}</p>
            <p>Phone: ${orderData.buyerPhone}</p>
          </div>
        </div>

          <div class="table-container">
            <table class="items-table">
              <thead>
                <tr class="table-header">
                  <th class="table-cell text-left">Product Title</th>
                  <th class="table-cell text-center">HSN/SAC</th>
                  <th class="table-cell text-center">Qty</th>
                  <th class="table-cell text-right">Actual Price (MRP) ₹</th>
                  <th class="table-cell text-right">Discounts ₹</th>
                  <th class="table-cell text-right">Selling Subtotal ₹</th>
                  <th class="table-cell text-right">Taxable Value ₹</th>
                  ${hasGstItems ? (isIntrastate ? '<th class="table-cell text-right">CGST ₹</th><th class="table-cell text-right">SGST ₹</th>' : '<th class="table-cell text-right">IGST ₹</th>') : ''}
                  <th class="table-cell text-right">Total Amount ₹</th>
                </tr>
              </thead>
          <tbody>
            ${orderData.items.map((item) => {
        const itemTotal = (item.finalPrice || item.price) * item.quantity;
        const itemOriginalPrice = (item.originalPrice ? item.originalPrice * item.quantity : (originalAmount && totalQuantity ? (originalAmount / totalQuantity) * item.quantity : itemTotal));
        const itemProductDiscount = item.discount !== undefined && item.discount > 0 ? item.discount : Math.max(0, itemOriginalPrice - itemTotal);
        const itemGstRate = item.gstRate ?? item.taxRate ?? 18;
        const itemHsnCode = item.hsnCode || item.sacCode || '8518';

        const gstCalc = this.calculateItemGST({ ...item, price: item.price, gstRate: itemGstRate }, isIntrastate);

        return `
                <tr>
                  <td class="table-cell">
                    <div>
                      <p style="font-weight: 500;">${item.name || item.title || item.productName || 'Product'}</p>
                      <p style="font-size: 9px; color: #666;">${itemGstRate === 0 ? 'Exempt' : (isIntrastate ? `CGST+SGST: ${itemGstRate}%` : `IGST: ${itemGstRate}%`)}</p>
                    </div>
                  </td>
                  <td class="table-cell" style="text-align: center;">${itemHsnCode}</td>
                  <td class="table-cell" style="text-align: center;">${item.quantity}</td>
                  <td class="table-cell" style="text-align: right;">₹${itemOriginalPrice.toFixed(2)}</td>
                  <td class="table-cell" style="text-align: right; color: #dc2626;">${itemProductDiscount > 0 ? `-₹${itemProductDiscount.toFixed(2)}` : '₹0.00'}</td>
                  <td class="table-cell" style="text-align: right;">₹${itemTotal.toFixed(2)}</td>
                  <td class="table-cell" style="text-align: right;">₹${gstCalc.taxableValue.toFixed(2)}</td>
                  ${hasGstItems ? (isIntrastate ?
            `<td class="table-cell" style="text-align: right;">₹${gstCalc.cgst.toFixed(2)}</td>
                     <td class="table-cell" style="text-align: right;">₹${gstCalc.sgst.toFixed(2)}</td>` :
            `<td class="table-cell" style="text-align: right;">₹${gstCalc.igst.toFixed(2)}</td>`) : ''}
                  <td class="table-cell" style="text-align: right; font-weight: 600;">₹${(itemGstRate === 0 ? itemTotal : gstCalc.totalAmount).toFixed(2)}</td>
                </tr>
              `;
      }).join('')}
            ${totalDelivery > 0 ? `
            <tr>
              <td class="table-cell">
                <div>
                  <p style="font-weight: 500;">Delivery Charges</p>
                  <p style="font-size: 9px; color: #666;">${isIntrastate ? 'CGST+SGST: 18%' : 'IGST: 18.0%'}</p>
                </div>
              </td>
              <td class="table-cell" style="text-align: center;">996519</td>
              <td class="table-cell" style="text-align: center;">1</td>
              <td class="table-cell" style="text-align: right;">₹${totalDelivery.toFixed(2)}</td>
              <td class="table-cell" style="text-align: right;">₹0.00</td>
              <td class="table-cell" style="text-align: right;">₹${totalDelivery.toFixed(2)}</td>
              <td class="table-cell" style="text-align: right;">₹${deliveryCalc.taxableValue.toFixed(2)}</td>
              ${hasGstItems ? (isIntrastate ?
          `<td class="table-cell" style="text-align: right;">₹${deliveryCalc.cgst.toFixed(2)}</td>
                 <td class="table-cell" style="text-align: right;">₹${deliveryCalc.sgst.toFixed(2)}</td>` :
          `<td class="table-cell" style="text-align: right;">₹${deliveryCalc.igst.toFixed(2)}</td>`) : ''}
              <td class="table-cell" style="text-align: right; font-weight: 600;">₹${deliveryCalc.totalAmount.toFixed(2)}</td>
            </tr>` : ''}
            <tr class="total-row">
              <td class="table-cell">Total</td>
              <td class="table-cell"></td>
              <td class="table-cell" style="text-align: center;">${totalQuantity}</td>
              <td class="table-cell" style="text-align: right;">₹${originalAmount.toFixed(2)}</td>
              <td class="table-cell" style="text-align: right; color: #dc2626;">${totalDiscount > 0 ? `-₹${totalDiscount.toFixed(2)}` : '₹0.00'}</td>
              <td class="table-cell" style="text-align: right;">₹${(orderData.subtotal as number).toFixed(2)}</td>
              <td class="table-cell" style="text-align: right;">₹${invoiceTotalTaxable.toFixed(2)}</td>
              ${(() => {
        if (!hasGstItems) return '';
        return isIntrastate ?
          `<td class="table-cell" style="text-align: right;">₹${invoiceTotalCgst.toFixed(2)}</td>
                   <td class="table-cell" style="text-align: right;">₹${invoiceTotalSgst.toFixed(2)}</td>` :
          `<td class="table-cell" style="text-align: right;">₹${invoiceTotalIgst.toFixed(2)}</td>`;
      })()}
              <td class="table-cell" style="text-align: right;">₹${grandTotal.toFixed(2)}</td>
            </tr>
              </tbody>
            </table>
          </div>

        <div class="price-breakdown">
          <div class="price-details">
            <h4 style="font-weight: bold; margin-bottom: 8px; font-size: 12px;">Price Details</h4>
            <div class="price-item">
              <span>Actual Price (MRP) (${totalQuantity} items)</span>
              <span>₹${originalAmount.toFixed(2)}</span>
            </div>
            ${totalDiscount > 0 ? `
            <div class="price-item" style="color: #dc2626;">
              <span>Product Discount</span>
              <span>-₹${totalDiscount.toFixed(2)}</span>
            </div>` : ''}
            <div class="price-item" style="font-weight: 500; border-top: 1px solid #ccc; padding-top: 2px;">
              <span>Subtotal</span>
              <span>₹${(orderData.subtotal as number).toFixed(2)}</span>
            </div>
            <div class="price-item">
              <span>Delivery Charges</span>
              <span style="${totalDelivery === 0 ? 'color: #16a34a; font-weight: 500;' : ''}">${totalDelivery === 0 ? 'FREE' : `₹${totalDelivery.toFixed(2)}`}</span>
            </div>
            <div class="price-item" style="font-weight: 500; background: #f9f9f9; padding: 2px 4px; border-radius: 2px;">
              <span>Taxable Value (Incl. Delivery)</span>
              <span>₹${invoiceTotalTaxable.toFixed(2)}</span>
            </div>
            ${invoiceTotalTax > 0 || hasGstItems ? (isIntrastate ? `
            <div class="price-item">
              <span>CGST (${halfRate}%)</span>
              <span>₹${invoiceTotalCgst.toFixed(2)}</span>
            </div>
            <div class="price-item">
              <span>SGST (${halfRate}%)</span>
              <span>₹${invoiceTotalSgst.toFixed(2)}</span>
            </div>` : `
            <div class="price-item">
              <span>IGST (${firstItemGstRate}%)</span>
              <span>₹${invoiceTotalIgst.toFixed(2)}</span>
            </div>`) : ''}
          </div>
        </div>

        <div class="grand-total-section">
          <div class="grand-total">
            <p>Grand Total (Incl. All Taxes): ₹${grandTotal.toFixed(2)}</p>
          </div>
        </div>

          <div class="footer-section">
            <div class="footer-content">
              <div class="footer-left">
                <p class="footer-text"><strong>Returns Policy:</strong> Please return items with original packaging and invoice.</p>
                <p class="footer-text">The goods sold are intended for end user consumption and not for re-sale.</p>
                <p class="footer-text">*Keep this invoice and manufacturer box for warranty purposes.</p>
              </div>
              <div class="footer-right">
                <p class="company-signature">${INVOICE_COMPANY.legalName}</p>
                <div class="logo-section">
                  <div class="stamp-sig-wrap">
                    ${stampDataUri ? `<img src="${stampDataUri}" alt="Company Stamp" class="stamp-image" />` : ''}
                    ${signatureDataUri ? `<img src="${signatureDataUri}" alt="Authorized Signature" class="signature-image" />` : ''}
                  </div>
                  ${logoDataUri ? `<img src="${logoDataUri}" alt="Optima Connect Logo" class="company-logo" />` : ''}
                  <p class="signature-text">Authorized Signatory</p>
                  <p class="thank-you">Thank you</p>
                  <p class="shopping-text">(Shopping with us)</p>
                </div>
              </div>
            </div>
          </div>

          <div class="bottom-footer">
            <p>E. & O.E. | Contact: ${INVOICE_COMPANY.phone} | ${orderData.websiteUrl || orderData.platformUrl || ''}</p>
          </div>
        </div>
      </div>
    </body>
    </html>
    `;
  }

  /**
   * Retrieve aggregated monthly tax liabilities grouped by tax jurisdiction.
   * If `sellerId` is provided, isolates the aggregation to line items belonging to that merchant.
   * Otherwise, aggregates platform-wide tax totals.
   *
   * @param sellerId Optional seller email to filter merchant-specific liability
   * @param month Calendar month (1-12, defaults to current month)
   * @param year Calendar year (defaults to current year)
   * @returns Aggregated monthly tax report array
   */
  async getMonthlyTaxReport(sellerId?: string, month?: number, year?: number) {
    const currentDate = new Date();
    const targetMonth = month || currentDate.getMonth() + 1;
    const targetYear = year || currentDate.getFullYear();

    const startDate = new Date(targetYear, targetMonth - 1, 1);
    const endDate = new Date(targetYear, targetMonth, 0);

    const dateFilter = { invoiceDate: { $gte: startDate, $lte: endDate } };

    if (sellerId) {
      return await Invoice.aggregate([
        { $match: { ...dateFilter, $or: [{ sellerId }, { sellerEmails: sellerId }] } },
        { $unwind: "$items" },
        { $match: { $or: [{ "items.sellerEmail": sellerId }, { "items.sellerEmail": { $exists: false } }] } },
        {
          $group: {
            _id: "$taxRegion",
            totalSales: { $sum: "$items.total" },
            totalTax: { $sum: "$items.taxAmount" },
            totalGross: { $sum: "$items.total" },
            invoiceIds: { $addToSet: "$_id" }
          }
        },
        {
          $project: {
            sellerId,
            taxRegion: "$_id",
            totalSales: 1,
            totalTax: 1,
            totalGross: 1,
            invoiceCount: { $size: "$invoiceIds" },
            _id: 0
          }
        }
      ]);
    }

    return await Invoice.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: {
            sellerId: "$sellerId",
            taxRegion: "$taxRegion"
          },
          totalSales: { $sum: "$subtotal" },
          totalTax: { $sum: "$totalTax" },
          totalGross: { $sum: "$grandTotal" },
          invoiceCount: { $sum: 1 }
        }
      },
      {
        $project: {
          sellerId: "$_id.sellerId",
          taxRegion: "$_id.taxRegion",
          totalSales: 1,
          totalTax: 1,
          totalGross: 1,
          invoiceCount: 1,
          _id: 0
        }
      }
    ]);
  }

  /**
   * Export statutory tax invoices to a formatted CSV spreadsheet for accountant reconciliation and GSTR filing.
   * Writes the generated CSV to the `reports/` folder and returns the relative file path.
   *
   * @param sellerId Optional seller email to filter merchant-specific invoices
   * @param startDate Optional starting date of the reporting window
   * @param endDate Optional ending date of the reporting window
   * @returns Filesystem path to the generated CSV file
   */
  async exportTaxCSV(sellerId?: string, startDate?: Date, endDate?: Date): Promise<string> {
    const dateFilter: { invoiceDate?: { $gte: Date; $lte: Date } } = {};
    if (startDate && endDate) {
      dateFilter.invoiceDate = { $gte: startDate, $lte: endDate };
    }

    let csvHeader: string;
    let csvRows: string;

    if (sellerId) {
      const invoices = await Invoice.find({
        ...dateFilter,
        $or: [{ sellerId }, { sellerEmails: sellerId }]
      }).sort({ invoiceDate: -1 });

      csvHeader = "Invoice Number,Date,Order ID,Seller ID,Buyer ID,Item,Quantity,Item Total,Tax Amount,Tax Region\n";
      const rows: string[] = [];
      for (const invoice of invoices) {
        const items = (invoice.items || []).filter(
          (item) => !item.sellerEmail || item.sellerEmail === sellerId
        );
        for (const item of items) {
          rows.push(
            `${invoice.invoiceNumber},${invoice.invoiceDate.toISOString().split('T')[0]},${invoice.orderId},${sellerId},${invoice.buyerId},"${(item.name || '').replace(/"/g, '""')}",${item.quantity},${item.total},${item.taxAmount},${invoice.taxRegion}`
          );
        }
      }
      csvRows = rows.join('\n');
    } else {
      const invoices = await Invoice.find(dateFilter).sort({ invoiceDate: -1 });

      csvHeader = "Invoice Number,Date,Order ID,Seller ID,Buyer ID,Subtotal,Tax Amount,Grand Total,Tax Region\n";
      csvRows = invoices.map(invoice =>
        `${invoice.invoiceNumber},${invoice.invoiceDate.toISOString().split('T')[0]},${invoice.orderId},${invoice.sellerId},${invoice.buyerId},${invoice.subtotal},${invoice.totalTax},${invoice.grandTotal},${invoice.taxRegion}`
      ).join('\n');
    }

    const csvContent = csvHeader + csvRows;
    const fileName = `tax-report-${Date.now()}.csv`;
    const filePath = `reports/${fileName}`;

    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      await fs.promises.mkdir(dir, { recursive: true });
    }

    await fs.promises.writeFile(filePath, csvContent);
    return filePath;
  }

  /**
   * Determine statutory Indian GST slab percentage based on product category keyword or HSN code.
   * - 3%: Precious metals, gold, silver, jewelry (HSN 7113, 7114).
   * - 5%: Essential medicines, books, raw food grains.
   * - 28%: Luxury goods, automobiles, tobacco, aerated beverages.
   * - 18%: Courier delivery services (HSN 996519), industrial tools, and standard merchandise default.
   */
  private getTaxRateByCategory(categoryOrHsn: string | undefined): number {
    if (!categoryOrHsn) return 18; 

    const category = categoryOrHsn.toLowerCase();

    if (category.includes('gold') || category.includes('silver') ||
      category.includes('jewelry') || category.includes('jewellery') ||
      categoryOrHsn === '7113' || categoryOrHsn === '7114') {
      return 3;
    }

    if (category.includes('food') || category.includes('medicine') ||
      category.includes('book') || category.includes('newspaper')) {
      return 5;
    }

    if (category.includes('luxury') || category.includes('automobile') ||
      category.includes('tobacco') || category.includes('aerated')) {
      return 28;
    }

    if (categoryOrHsn === '996519' || category.includes('delivery') ||
      category.includes('service') || category.includes('shipping')) {
      return 18;
    }

    return 18;
  }

  /**
   * Normalize arbitrary state names, abbreviations, or metro city names into standard 2-letter Indian state codes.
   * Examples:
   * - 'Noida', 'Ghaziabad', 'Lucknow' -> 'UP'
   * - 'Gurgaon', 'Faridabad' -> 'HR'
   * - 'Bengaluru', 'Bangalore' -> 'KA'
   * - 'Mumbai', 'Pune' -> 'MH'
   */
  private normalizeState(state: string): string {
    if (!state) return '';

    const trimmed = state.trim();

    if (/^[A-Z]{2}$/.test(trimmed)) return trimmed;

    const stateMapping: Record<string, string> = {
      'uttar pradesh': 'UP', 'up': 'UP',
      'noida': 'UP', 'ghaziabad': 'UP', 'lucknow': 'UP', 'kanpur': 'UP',
      'agra': 'UP', 'meerut': 'UP', 'varanasi': 'UP', 'allahabad': 'UP',
      'prayagraj': 'UP', 'gorakhpur': 'UP', 'moradabad': 'UP', 'aligarh': 'UP',
      'bareilly': 'UP', 'saharanpur': 'UP', 'jhansi': 'UP', 'firozabad': 'UP',
      'mathura': 'UP', 'sahibabad': 'UP', 'hapur': 'UP', 'muzaffarnagar': 'UP',

      'delhi': 'DL', 'new delhi': 'DL', 'newdelhi': 'DL',

      'haryana': 'HR', 'gurgaon': 'HR', 'gurugram': 'HR', 'faridabad': 'HR',
      'panipat': 'HR', 'ambala': 'HR', 'rohtak': 'HR', 'hisar': 'HR',
      'sonipat': 'HR', 'karnal': 'HR',

      'maharashtra': 'MH', 'mumbai': 'MH', 'pune': 'MH', 'nagpur': 'MH',
      'nashik': 'MH', 'thane': 'MH', 'aurangabad': 'MH', 'solapur': 'MH',
      'navi mumbai': 'MH',

      'karnataka': 'KA', 'bangalore': 'KA', 'bengaluru': 'KA', 'mysore': 'KA',
      'mysuru': 'KA', 'hubli': 'KA', 'dharwad': 'KA',
      'mangalore': 'KA', 'mangaluru': 'KA', 'belgaum': 'KA', 'belagavi': 'KA',
      'shimoga': 'KA', 'shivamogga': 'KA', 'tumkur': 'KA', 'davangere': 'KA',
      'ballari': 'KA', 'bellary': 'KA', 'udupi': 'KA',

      'tamil nadu': 'TN', 'chennai': 'TN', 'coimbatore': 'TN', 'madurai': 'TN',
      'salem': 'TN', 'tiruchirappalli': 'TN', 'trichy': 'TN', 'tiruppur': 'TN',
      'vellore': 'TN', 'erode': 'TN',

      'telangana': 'TG', 'hyderabad': 'TG', 'warangal': 'TG',
      'nizamabad': 'TG', 'secunderabad': 'TG', 'karimnagar': 'TG',

      'west bengal': 'WB', 'kolkata': 'WB', 'howrah': 'WB', 'durgapur': 'WB',
      'asansol': 'WB', 'siliguri': 'WB',

      'gujarat': 'GJ', 'ahmedabad': 'GJ', 'surat': 'GJ', 'vadodara': 'GJ',
      'rajkot': 'GJ', 'bhavnagar': 'GJ', 'jamnagar': 'GJ', 'gandhinagar': 'GJ',

      'rajasthan': 'RJ', 'jaipur': 'RJ', 'jodhpur': 'RJ', 'kota': 'RJ',
      'udaipur': 'RJ', 'ajmer': 'RJ', 'bikaner': 'RJ', 'alwar': 'RJ',

      'madhya pradesh': 'MP', 'bhopal': 'MP', 'indore': 'MP', 'gwalior': 'MP',
      'jabalpur': 'MP', 'ujjain': 'MP',

      'bihar': 'BR', 'patna': 'BR', 'gaya': 'BR', 'bhagalpur': 'BR',
      'muzaffarpur': 'BR',

      'odisha': 'OR', 'orissa': 'OR', 'bhubaneswar': 'OR', 'cuttack': 'OR',
      'rourkela': 'OR', 'sambalpur': 'OR',

      'kerala': 'KL', 'kochi': 'KL', 'thiruvananthapuram': 'KL',
      'trivandrum': 'KL', 'kozhikode': 'KL', 'calicut': 'KL',
      'thrissur': 'KL', 'kollam': 'KL',

      'punjab': 'PB', 'ludhiana': 'PB', 'amritsar': 'PB', 'jalandhar': 'PB',
      'patiala': 'PB',

      'chandigarh': 'CH',

      'assam': 'AS', 'guwahati': 'AS', 'silchar': 'AS',

      'jharkhand': 'JH', 'ranchi': 'JH', 'jamshedpur': 'JH', 'dhanbad': 'JH',

      'himachal pradesh': 'HP', 'shimla': 'HP', 'dharamshala': 'HP',

      'uttarakhand': 'UT', 'uttaranchal': 'UT', 'dehradun': 'UT',
      'haridwar': 'UT', 'rishikesh': 'UT', 'roorkee': 'UT',

      'chhattisgarh': 'CT', 'raipur': 'CT', 'bhilai': 'CT', 'bilaspur': 'CT',

      'goa': 'GA', 'panaji': 'GA', 'margao': 'GA',

      'jammu and kashmir': 'JK', 'jammu': 'JK', 'srinagar': 'JK',

      'andhra pradesh': 'AP', 'visakhapatnam': 'AP', 'vizag': 'AP',
      'vijayawada': 'AP', 'guntur': 'AP', 'tirupati': 'AP',

      'manipur': 'MN', 'meghalaya': 'ML', 'mizoram': 'MZ',
      'nagaland': 'NL', 'tripura': 'TR', 'south tripura': 'TR',
      'sikkim': 'SK', 'arunachal pradesh': 'AR',
      'puducherry': 'PY', 'pondicherry': 'PY',
      'andaman and nicobar': 'AN', 'lakshadweep': 'LD',
      'dadra and nagar haveli': 'DN', 'daman and diu': 'DD',
    };

    const normalized = trimmed.toLowerCase();

    if (stateMapping[normalized]) return stateMapping[normalized];

    for (const [key, code] of Object.entries(stateMapping)) {
      if (normalized.includes(key) || key.includes(normalized)) return code;
    }

    return '';
  }

  /**
   * Retrieve itemized statutory tax breakdown for an order.
   * Inspects line items, applies intra-state vs inter-state tax rules, computes CGST/SGST/IGST,
   * delivery GST, and discounts to produce a transparent tax audit breakdown.
   *
   * @param orderId MongoDB ID or transaction reference of the order
   * @returns Structured tax breakdown object or null if order not found
   */
  async getOrderTaxBreakdown(orderId: string) {
    const Checkout = (await import('../checkout/checkout.model')).default;
    let order: (CheckoutDocument & { buyerState?: string; sellerState?: string }) | null = null;

    if (orderId.match(/^[0-9a-fA-F]{24}$/)) {
      order = await Checkout.findById(orderId);
    }

    if (!order) {
      order = await Checkout.findOne({
        $or: [
          { gatewayOrderId: orderId },
          { transactionId: orderId },
          { 'paymentDetails.orderId': orderId },
          { 'paymentDetails.paymentId': orderId },
        ],
      });
    }

    if (!order) {
      return null;
    }

    const isIntrastate = order.taxType === 'INTRASTATE' || 
      (order.buyerState && order.sellerState && order.buyerState === order.sellerState);

    const subtotal = order.totalAmount || order.totalPrice || 0;
    const discount = order.discount || 0;
    const delivery = (order.deliveryCharges || order.shippingCost || 0);
    const taxableAmount = Math.max(0, subtotal - discount) + delivery;

    const cgst = order.cgst ?? (isIntrastate ? (order.taxAmount || 0) / 2 : 0);
    const sgst = order.sgst ?? (isIntrastate ? (order.taxAmount || 0) / 2 : 0);
    const igst = order.igst ?? (!isIntrastate ? (order.taxAmount || 0) : 0);
    const totalTax = order.taxAmount ?? (cgst + sgst + igst);

    const items = (order.items || []).map((item) => {
      const itemPrice = (item.price || 0) * (item.quantity || 1);
      const itemGstRate = item.gstRate ?? order.gstRate ?? 18;
      const itemCgst = isIntrastate ? (itemPrice * itemGstRate) / 200 : 0;
      const itemSgst = isIntrastate ? (itemPrice * itemGstRate) / 200 : 0;
      const itemIgst = !isIntrastate ? (itemPrice * itemGstRate) / 100 : 0;

      return {
        productId: item.productId,
        name: item.name || 'Product',
        hsnCode: item.hsnCode || 'N/A',
        quantity: item.quantity || 1,
        unitPrice: item.price || 0,
        totalPrice: itemPrice,
        gstRate: itemGstRate,
        cgst: Number(itemCgst.toFixed(2)),
        sgst: Number(itemSgst.toFixed(2)),
        igst: Number(itemIgst.toFixed(2)),
        totalTax: Number((itemCgst + itemSgst + itemIgst).toFixed(2)),
      };
    });

    return {
      orderId: order._id,
      orderNumber: order.transactionId || order._id,
      status: order.status,
      taxType: isIntrastate ? 'INTRASTATE' : 'INTERSTATE',
      buyerState: order.buyerState || order.shippingDetails?.state || 'N/A',
      sellerState: order.sellerState || 'Delhi',
      subtotal: Number(subtotal.toFixed(2)),
      discount: Number(discount.toFixed(2)),
      taxableAmount: Number(taxableAmount.toFixed(2)),
      cgst: Number(cgst.toFixed(2)),
      sgst: Number(sgst.toFixed(2)),
      igst: Number(igst.toFixed(2)),
      totalTax: Number(totalTax.toFixed(2)),
      deliveryCharges: Number((order.deliveryCharges || order.shippingCost || 0).toFixed(2)),
      deliveryGST: Number((order.deliveryGST || 0).toFixed(2)),
      grandTotal: Number((order.grandTotal || (taxableAmount + totalTax)).toFixed(2)),
      items,
    };
  }
}

export const GSTServices = new GSTService();