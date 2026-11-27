import { Quotation } from './quotation.model';
import { IQuotation, TQuotationItem, TQuotationStatus } from './quotation.interface';
import { Types } from 'mongoose';
import crypto from 'crypto';

// Helper to convert number to Indian Currency Words (e.g. "Thirty-Five Thousand Five Hundred Eighteen Rupees Only")
export const numberToIndianWords = (num: number): string => {
  if (!num || isNaN(num)) return 'Zero Rupees Only';

  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const convertTwoDigits = (n: number): string => {
    if (n < 20) return a[n];
    const tens = b[Math.floor(n / 10)];
    const units = a[n % 10];
    return tens + (units ? ' ' + units : '');
  };

  const convertThreeDigits = (n: number): string => {
    const hundreds = Math.floor(n / 100);
    const remainder = n % 100;
    let res = '';
    if (hundreds > 0) {
      res += a[hundreds] + ' Hundred';
      if (remainder > 0) res += ' ';
    }
    if (remainder > 0) {
      res += convertTwoDigits(remainder);
    }
    return res;
  };

  const integerPart = Math.floor(num);
  const decimalPart = Math.round((num - integerPart) * 100);

  if (integerPart === 0 && decimalPart === 0) return 'Zero Rupees Only';

  let current = integerPart;
  const parts: string[] = [];

  // Crores
  if (current >= 10000000) {
    const crores = Math.floor(current / 10000000);
    parts.push(convertThreeDigits(crores) + ' Crore');
    current %= 10000000;
  }

  // Lakhs
  if (current >= 100000) {
    const lakhs = Math.floor(current / 100000);
    parts.push(convertTwoDigits(lakhs) + ' Lakh');
    current %= 100000;
  }

  // Thousands
  if (current >= 1000) {
    const thousands = Math.floor(current / 1000);
    parts.push(convertTwoDigits(thousands) + ' Thousand');
    current %= 1000;
  }

  // Hundreds & Remaining
  if (current > 0) {
    parts.push(convertThreeDigits(current));
  }

  let words = parts.join(' ') + ' Rupees';

  if (decimalPart > 0) {
    words += ' and ' + convertTwoDigits(decimalPart) + ' Paise';
  }

  return words + ' Only';
};

// Statutory Indian HSN resolver for industrial & B2B commodities
export const resolveIndustrialHsn = (nameOrDesc = '', category = ''): string => {
  const str = `${nameOrDesc} ${category}`.toLowerCase();

  if (/weld.*electr|electrode|flux|solder|brazing/.test(str)) return '8311';
  if (/welding|mig|tig|inverter machine|arc weld|spot weld/.test(str)) return '8515';
  if (/drill|grinder|sander|saw|cutter|power tool|hand tool|wrench|spanner|plier|hammer|rotary/.test(str)) return '8467';
  if (/cable|wire|cord|conductor|copper wire|aluminum wire/.test(str)) return '8544';
  if (/safety shoe|work boot|boot|gum boot|footwear/.test(str)) return '6402';
  if (/helmet|hard hat|face shield/.test(str)) return '6506';
  if (/glove|hand glove|nitrile|latex glove/.test(str)) return '4015';
  if (/safety jacket|reflective vest|apron|coverall/.test(str)) return '6203';
  if (/valve|butterfly valve|ball valve|gate valve|check valve|solenoid/.test(str)) return '8481';
  if (/pump|submersible|centrifugal|water pump|slurry pump/.test(str)) return '8413';
  if (/motor|electric motor|generator|dynamo|alternator/.test(str)) return '8501';
  if (/bearing|ball bearing|roller bearing|taper bearing|pillow block/.test(str)) return '8482';
  if (/bolt|nut|screw|fastener|washer|rivet|anchor|stud/.test(str)) return '7318';
  if (/abrasive|cutting wheel|grinding disc|flap disc|sand paper/.test(str)) return '6804';
  if (/multimeter|clamp meter|caliper|micrometer|tester|gauge|measuring/.test(str)) return '9031';
  if (/mcb|switch|socket|relay|contactor|fuse|mccb|circuit breaker/.test(str)) return '8536';
  if (/solar|photovoltaic|pv module|solar panel/.test(str)) return '8541';
  if (/compressor|air compressor|blower|pneumatic/.test(str)) return '8414';
  if (/pipe|tube|hose|fitting|flange|elbow/.test(str)) return '7307';
  if (/paint|primer|coating|spray paint|thinner|enamel/.test(str)) return '3208';
  if (/lubricant|grease|engine oil|hydraulic oil|wd-40/.test(str)) return '2710';
  if (/adhesive|sealant|silicone|tape|fevicol|epoxy|loctite/.test(str)) return '3506';
  if (/light|led|lamp|luminaire|floodlight|torch/.test(str)) return '9405';
  if (/battery|ups|inverter|accumulator/.test(str)) return '8507';
  if (/computer|laptop|printer|scanner|keyboard/.test(str)) return '8471';
  if (/freight|transport|courier|shipping|delivery/.test(str)) return '996519';

  return '8467'; // Standard industrial goods default
};

// Generate sequential quote number e.g. IG-QT-2026-0001
const generateQuoteNumber = async (): Promise<string> => {
  const currentYear = new Date().getFullYear();
  const prefix = `IG-QT-${currentYear}-`;

  const latestQuote = await Quotation.findOne({
    quoteNumber: { $regex: `^${prefix}` }
  })
    .sort({ createdAt: -1 })
    .select('quoteNumber')
    .lean();

  let nextSeq = 1;
  if (latestQuote?.quoteNumber) {
    const lastNumPart = latestQuote.quoteNumber.replace(prefix, '');
    const parsed = parseInt(lastNumPart, 10);
    if (!isNaN(parsed)) {
      nextSeq = parsed + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
};

// Recalculate quotation line items and summaries
export const calculateQuotationTotals = (
  items: TQuotationItem[],
  customerState: string,
  sellerState = 'Delhi',
  orderDiscount = 0,
  shippingCost = 0
) => {
  const normalizedCustomerState = (customerState || '').trim().toLowerCase();
  const normalizedSellerState = (sellerState || 'delhi').trim().toLowerCase();
  const isIntrastate =
    Boolean(normalizedCustomerState) &&
    normalizedCustomerState === normalizedSellerState;

  let totalQuantity = 0;
  let totalGrossAmount = 0;
  let totalOriginalAmount = 0;
  let totalProductDiscount = 0;
  let totalTaxableValue = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;

  const calculatedItems = items.map((item) => {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    const originalPrice = Math.max(unitPrice, Number(item.originalPrice) || unitPrice);
    const resolvedHsn = (item.hsnCode || resolveIndustrialHsn(item.name)).trim();

    // Calculate item discount with support for base discount % and extra item discount %
    const baseDiscountPercent = Math.max(0, Number(item.discountPercent) || 0);
    const extraDiscountPercent = Math.max(0, Number(item.extraDiscountPercent) || 0);
    const totalDiscountPercent = Math.min(100, baseDiscountPercent + extraDiscountPercent);

    let discountAmount = Number(item.discountAmount) || 0;
    if (totalDiscountPercent > 0 && originalPrice > 0) {
      discountAmount = Number(((originalPrice * totalDiscountPercent) / 100).toFixed(2));
    } else if (totalDiscountPercent > 0 && unitPrice > 0) {
      discountAmount = Number(((unitPrice * totalDiscountPercent) / 100).toFixed(2));
    }

    let netUnitRate = unitPrice;
    if (originalPrice > 0 && discountAmount > 0) {
      if (unitPrice === 0 || unitPrice === originalPrice) {
        netUnitRate = Math.max(0, originalPrice - discountAmount);
      } else {
        netUnitRate = unitPrice;
      }
    }

    const grossAmount = qty * originalPrice;
    const taxableValue = Number((qty * netUnitRate).toFixed(2));
    const totalLineDiscount = Math.max(0, Number((grossAmount - taxableValue).toFixed(2)));

    const gstRate = Number(item.gstRate) || 18;
    const taxAmount = (taxableValue * gstRate) / 100;

    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (isIntrastate) {
      cgst = Number((taxAmount / 2).toFixed(2));
      sgst = Number((taxAmount / 2).toFixed(2));
    } else {
      igst = Number(taxAmount.toFixed(2));
    }

    const totalAmount = Number((taxableValue + taxAmount).toFixed(2));

    totalQuantity += qty;
    totalGrossAmount += grossAmount;
    totalOriginalAmount += grossAmount;
    totalProductDiscount += totalLineDiscount;
    totalTaxableValue += taxableValue;
    totalCgst += cgst;
    totalSgst += sgst;
    totalIgst += igst;

    return {
      ...item,
      hsnCode: resolvedHsn,
      quantity: qty,
      originalPrice,
      unitPrice: netUnitRate,
      discountPercent: baseDiscountPercent,
      extraDiscountPercent,
      discountAmount,
      grossAmount: Number(grossAmount.toFixed(2)),
      taxableValue: Number(taxableValue.toFixed(2)),
      gstRate,
      cgst,
      sgst,
      igst,
      totalAmount,
    };
  });

  // Shipping tax (Standard 18% GST on Freight)
  const freightAmount = Math.max(0, Number(shippingCost) || 0);
  let freightCgst = 0;
  let freightSgst = 0;
  let freightIgst = 0;
  if (freightAmount > 0) {
    if (isIntrastate) {
      freightCgst = Number((freightAmount * 0.09).toFixed(2));
      freightSgst = Number((freightAmount * 0.09).toFixed(2));
      totalCgst += freightCgst;
      totalSgst += freightSgst;
    } else {
      freightIgst = Number((freightAmount * 0.18).toFixed(2));
      totalIgst += freightIgst;
    }
  }

  // Commercial Order Discount
  const cleanOrderDiscount = Math.max(0, Number(orderDiscount) || 0);
  const netOrderTaxable = Math.max(0, totalTaxableValue - cleanOrderDiscount);

  const grandTotal = Math.round(netOrderTaxable + totalCgst + totalSgst + totalIgst + freightAmount);
  const grandTotalWords = numberToIndianWords(grandTotal);

  return {
    items: calculatedItems,
    isIntrastate,
    totalQuantity,
    totalGrossAmount: Number(totalGrossAmount.toFixed(2)),
    totalOriginalAmount: Number(totalOriginalAmount.toFixed(2)),
    totalProductDiscount: Number((totalProductDiscount + cleanOrderDiscount).toFixed(2)),
    orderDiscount: cleanOrderDiscount,
    shippingCost: freightAmount,
    totalTaxableValue: Number(netOrderTaxable.toFixed(2)),
    totalCgst: Number(totalCgst.toFixed(2)),
    totalSgst: Number(totalSgst.toFixed(2)),
    totalIgst: Number(totalIgst.toFixed(2)),
    grandTotal,
    grandTotalWords,
  };
};

export const QuotationService = {
  createQuotation: async (payload: Partial<IQuotation>, adminUserId?: string) => {
    const quoteNumber = payload.quoteNumber || (await generateQuoteNumber());

    const quoteDate = payload.quoteDate ? new Date(payload.quoteDate) : new Date();
    const validityDays = Number(payload.validityDays) || 7;
    const validUntil = payload.validUntil
      ? new Date(payload.validUntil)
      : new Date(quoteDate.getTime() + validityDays * 24 * 60 * 60 * 1000);

    const customerState =
      payload.customer?.shippingAddress?.state ||
      payload.customer?.billingAddress?.state ||
      '';
    const sellerState = payload.sellerState || 'Delhi';

    const calculated = calculateQuotationTotals(
      payload.items || [],
      customerState,
      sellerState,
      payload.orderDiscount,
      payload.shippingCost
    );

    const publicToken = crypto.randomBytes(16).toString('hex');

    const quotation = await Quotation.create({
      ...payload,
      quoteNumber,
      quoteDate,
      validUntil,
      validityDays,
      sellerState,
      placeOfSupply: customerState || sellerState,
      ...calculated,
      publicToken,
      createdBy: adminUserId ? new Types.ObjectId(adminUserId) : undefined,
      status: payload.status || 'draft',
      statusHistory: [
        {
          status: payload.status || 'draft',
          changedAt: new Date(),
          note: 'Quotation created',
        },
      ],
    });

    return quotation;
  },

  getAllQuotations: async (query: Record<string, unknown>) => {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};

    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }

    if (query.search) {
      const searchRegex = new RegExp(String(query.search).trim(), 'i');
      filter.$or = [
        { quoteNumber: searchRegex },
        { 'customer.name': searchRegex },
        { 'customer.phone': searchRegex },
        { 'customer.email': searchRegex },
        { 'customer.companyName': searchRegex },
        { 'customer.gstin': searchRegex },
      ];
    }

    if (query.startDate && query.endDate) {
      filter.createdAt = {
        $gte: new Date(String(query.startDate)),
        $lte: new Date(String(query.endDate)),
      };
    }

    const [data, total] = await Promise.all([
      Quotation.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Quotation.countDocuments(filter),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  getQuotationById: async (id: string) => {
    if (!Types.ObjectId.isValid(id)) {
      throw new Error('Invalid quotation ID');
    }
    const quotation = await Quotation.findById(id).lean();
    if (!quotation) {
      throw new Error('Quotation not found');
    }
    return quotation;
  },

  getQuotationByPublicToken: async (token: string) => {
    const quotation = await Quotation.findOne({ publicToken: token }).lean();
    if (!quotation) {
      throw new Error('Quotation not found or link has expired');
    }
    return quotation;
  },

  updateQuotation: async (id: string, payload: Partial<IQuotation>) => {
    if (!Types.ObjectId.isValid(id)) {
      throw new Error('Invalid quotation ID');
    }

    const existing = await Quotation.findById(id);
    if (!existing) {
      throw new Error('Quotation not found');
    }

    const customerState =
      payload.customer?.shippingAddress?.state ||
      payload.customer?.billingAddress?.state ||
      existing.customer?.shippingAddress?.state ||
      existing.customer?.billingAddress?.state ||
      '';
    const sellerState = payload.sellerState || existing.sellerState || 'Delhi';

    const calculated = calculateQuotationTotals(
      payload.items || existing.items,
      customerState,
      sellerState,
      payload.orderDiscount ?? existing.orderDiscount,
      payload.shippingCost ?? existing.shippingCost
    );

    let validUntil = existing.validUntil;
    if (payload.validityDays) {
      const quoteDate = payload.quoteDate ? new Date(payload.quoteDate) : existing.quoteDate;
      validUntil = new Date(quoteDate.getTime() + Number(payload.validityDays) * 24 * 60 * 60 * 1000);
    } else if (payload.validUntil) {
      validUntil = new Date(payload.validUntil);
    }

    Object.assign(existing, {
      ...payload,
      validUntil,
      placeOfSupply: customerState || sellerState,
      ...calculated,
    });

    await existing.save();
    return existing;
  },

  updateQuotationStatus: async (
    id: string,
    status: TQuotationStatus,
    note?: string
  ) => {
    if (!Types.ObjectId.isValid(id)) {
      throw new Error('Invalid quotation ID');
    }

    const quotation = await Quotation.findById(id);
    if (!quotation) {
      throw new Error('Quotation not found');
    }

    quotation.status = status;
    quotation.statusHistory = quotation.statusHistory || [];
    quotation.statusHistory.push({
      status,
      changedAt: new Date(),
      note: note || `Status changed to ${status}`,
    });

    await quotation.save();
    return quotation;
  },

  deleteQuotation: async (id: string) => {
    if (!Types.ObjectId.isValid(id)) {
      throw new Error('Invalid quotation ID');
    }
    const result = await Quotation.findByIdAndDelete(id);
    if (!result) {
      throw new Error('Quotation not found');
    }
    return result;
  },

  getQuotationStats: async () => {
    const stats = await Quotation.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalValue: { $sum: '$grandTotal' },
        },
      },
    ]);

    const totalQuotes = await Quotation.countDocuments();
    const totalQuotedValue = stats.reduce((sum, item) => sum + (item.totalValue || 0), 0);

    const statusCounts: Record<string, number> = {
      draft: 0,
      sent: 0,
      viewed: 0,
      approved: 0,
      rejected: 0,
      expired: 0,
      converted: 0,
    };

    stats.forEach((item) => {
      if (item._id && statusCounts[item._id] !== undefined) {
        statusCounts[item._id] = item.count;
      }
    });

    return {
      totalQuotes,
      totalQuotedValue,
      statusCounts,
    };
  },
};
