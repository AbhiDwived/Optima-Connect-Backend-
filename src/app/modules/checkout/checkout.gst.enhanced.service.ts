import Product from '../product/product.model';
import { Seller } from '../seller/seller.model';
import Category from '../category/category.model';
import { getGSTRateByHSN } from '../hsn/hsn.service';
import { GSTServices } from '../tax/gst.service';
import logger from '../../utils/logger';

/**
 * Mapping dictionary of Indian states, Union Territories, and major commercial cities
 * to their official 2-letter state codes for Indian GST tax calculations.
 */
const STATE_MAPPING: Record<string, string> = {

  'uttar pradesh': 'UP', 'up': 'UP',
  'noida': 'UP', 'ghaziabad': 'UP', 'lucknow': 'UP', 'kanpur': 'UP',
  'agra': 'UP', 'meerut': 'UP', 'varanasi': 'UP', 'allahabad': 'UP',
  'prayagraj': 'UP', 'gorakhpur': 'UP', 'moradabad': 'UP', 'aligarh': 'UP',
  'bareilly': 'UP', 'saharanpur': 'UP', 'jhansi': 'UP', 'firozabad': 'UP',
  'mathura': 'UP', 'sahibabad': 'UP', 'hapur': 'UP', 'muzaffarnagar': 'UP',
  'rampur': 'UP', 'shahjahanpur': 'UP', 'sitapur': 'UP', 'bulandshahr': 'UP',

  'delhi': 'DL', 'new delhi': 'DL', 'newdelhi': 'DL',

  'haryana': 'HR', 'gurgaon': 'HR', 'gurugram': 'HR', 'faridabad': 'HR',
  'panipat': 'HR', 'ambala': 'HR', 'rohtak': 'HR', 'hisar': 'HR',
  'sonipat': 'HR', 'karnal': 'HR', 'bhiwani': 'HR',

  'maharashtra': 'MH', 'mumbai': 'MH', 'pune': 'MH', 'nagpur': 'MH',
  'nashik': 'MH', 'thane': 'MH', 'aurangabad': 'MH', 'solapur': 'MH',
  'kolhapur': 'MH', 'navi mumbai': 'MH', 'amravati': 'MH', 'akola': 'MH',

  'karnataka': 'KA', 'bangalore': 'KA', 'bengaluru': 'KA', 'mysore': 'KA',
  'mysuru': 'KA', 'hubli': 'KA', 'dharwad': 'KA', 'mangalore': 'KA',
  'mangaluru': 'KA', 'belgaum': 'KA', 'belagavi': 'KA', 'shimoga': 'KA',
  'shivamogga': 'KA', 'tumkur': 'KA', 'davangere': 'KA', 'ballari': 'KA',
  'bellary': 'KA', 'udupi': 'KA',

  'tamil nadu': 'TN', 'chennai': 'TN', 'coimbatore': 'TN', 'madurai': 'TN',
  'salem': 'TN', 'tiruchirappalli': 'TN', 'trichy': 'TN', 'tiruppur': 'TN',
  'vellore': 'TN', 'erode': 'TN', 'tirunelveli': 'TN',

  'telangana': 'TG', 'hyderabad': 'TG', 'warangal': 'TG', 'nizamabad': 'TG',
  'karimnagar': 'TG', 'khammam': 'TG', 'secunderabad': 'TG',

  'west bengal': 'WB', 'kolkata': 'WB', 'howrah': 'WB', 'durgapur': 'WB',
  'asansol': 'WB', 'siliguri': 'WB', 'burdwan': 'WB', 'bardhaman': 'WB',

  'gujarat': 'GJ', 'ahmedabad': 'GJ', 'surat': 'GJ', 'vadodara': 'GJ',
  'rajkot': 'GJ', 'bhavnagar': 'GJ', 'jamnagar': 'GJ', 'gandhinagar': 'GJ',
  'junagadh': 'GJ', 'anand': 'GJ',

  'rajasthan': 'RJ', 'jaipur': 'RJ', 'jodhpur': 'RJ', 'kota': 'RJ',
  'udaipur': 'RJ', 'ajmer': 'RJ', 'bikaner': 'RJ', 'alwar': 'RJ',
  'sikar': 'RJ', 'bharatpur': 'RJ',

  'madhya pradesh': 'MP', 'bhopal': 'MP', 'indore': 'MP', 'gwalior': 'MP',
  'jabalpur': 'MP', 'ujjain': 'MP', 'sagar': 'MP', 'rewa': 'MP',

  'bihar': 'BR', 'patna': 'BR', 'gaya': 'BR', 'bhagalpur': 'BR',
  'muzaffarpur': 'BR', 'darbhanga': 'BR', 'purnia': 'BR',

  'odisha': 'OR', 'orissa': 'OR', 'bhubaneswar': 'OR', 'cuttack': 'OR',
  'rourkela': 'OR', 'puri': 'OR', 'sambalpur': 'OR',

  'kerala': 'KL', 'kochi': 'KL', 'thiruvananthapuram': 'KL',
  'trivandrum': 'KL', 'kozhikode': 'KL', 'calicut': 'KL',
  'thrissur': 'KL', 'kollam': 'KL', 'malappuram': 'KL',

  'punjab': 'PB', 'ludhiana': 'PB', 'amritsar': 'PB', 'jalandhar': 'PB',
  'patiala': 'PB', 'bhatinda': 'PB', 'bathinda': 'PB',

  'chandigarh': 'CH',

  'assam': 'AS', 'guwahati': 'AS', 'dispur': 'AS', 'silchar': 'AS',
  'dibrugarh': 'AS', 'jorhat': 'AS',

  'jharkhand': 'JH', 'ranchi': 'JH', 'jamshedpur': 'JH', 'dhanbad': 'JH',
  'bokaro': 'JH', 'hazaribagh': 'JH',

  'himachal pradesh': 'HP', 'shimla': 'HP', 'dharamshala': 'HP',
  'solan': 'HP', 'mandi': 'HP',

  'uttarakhand': 'UT', 'uttaranchal': 'UT', 'dehradun': 'UT',
  'haridwar': 'UT', 'rishikesh': 'UT', 'roorkee': 'UT', 'haldwani': 'UT',

  'chhattisgarh': 'CT', 'raipur': 'CT', 'bhilai': 'CT', 'bilaspur': 'CT',
  'durg': 'CT', 'korba': 'CT',

  'goa': 'GA', 'panaji': 'GA', 'margao': 'GA', 'vasco': 'GA',

  'jammu and kashmir': 'JK', 'jammu': 'JK', 'srinagar': 'JK', 'leh': 'JK',

  'andhra pradesh': 'AP', 'visakhapatnam': 'AP', 'vizag': 'AP',
  'vijayawada': 'AP', 'guntur': 'AP', 'nellore': 'AP', 'tirupati': 'AP',
  'kurnool': 'AP', 'amaravati': 'AP',

  'manipur': 'MN', 'imphal': 'MN',
  'meghalaya': 'ML', 'shillong': 'ML',
  'mizoram': 'MZ', 'aizawl': 'MZ',
  'nagaland': 'NL', 'kohima': 'NL',
  'tripura': 'TR', 'south tripura': 'TR', 'agartala': 'TR',
  'sikkim': 'SK', 'gangtok': 'SK',
  'arunachal pradesh': 'AR', 'itanagar': 'AR',
  'andaman and nicobar': 'AN', 'port blair': 'AN',
  'lakshadweep': 'LD', 'kavaratti': 'LD',
  'dadra and nagar haveli': 'DN', 'daman and diu': 'DD', 'daman': 'DD', 'diu': 'DD',
  'puducherry': 'PY', 'pondicherry': 'PY',
};

/**
 * Normalizes free-form city or state text into an official 2-letter Indian state code.
 * Defaults to 'UP' (Uttar Pradesh) if unrecognized.
 */
export const mapLocationToStateCode = (location: string): string => {
  if (!location) return 'UP';

  const n = location.toLowerCase().trim();

  if (STATE_MAPPING[n]) return STATE_MAPPING[n];

  if (/^[A-Z]{2}$/.test(location.trim())) return location.trim().toUpperCase();

  for (const [key, code] of Object.entries(STATE_MAPPING)) {
    if (n.includes(key) || key.includes(n)) return code;
  }

  return 'UP'; 
};

interface EnhancedGSTCalculation {
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  totalAmount: number;
  taxType: 'INTRASTATE' | 'INTERSTATE';
  gstRate: number;
  hsnCode: string;
  taxableValue: number;
}

export interface CheckoutItem {
  productId: string;
  quantity: number;
  price: number;
  finalPrice?: number;
  sellerEmail?: string;
  [key: string]: unknown;
}

/**
 * Resolves the state where the seller's registered warehouse/brand is located.
 * Uses an in-memory cache to avoid duplicate database lookups during a single checkout.
 */
const resolveSellerState = async (
  sellerEmail: string | undefined,
  cache: Map<string, string>,
  fallback: string
): Promise<string> => {
  if (!sellerEmail) return fallback;
  if (cache.has(sellerEmail)) return cache.get(sellerEmail)!;

  try {
    const seller = await Seller.findOne({ userEmail: sellerEmail });
    const state = seller?.brand?.address?.state || fallback;
    cache.set(sellerEmail, state);
    return state;
  } catch {
    cache.set(sellerEmail, fallback);
    return fallback;
  }
};

/**
 * Calculates itemized Indian GST (Goods and Services Tax) for all items in an order.
 * 
 * Key business rules:
 * - Compares buyer state with seller state for each item.
 * - Same state (Intrastate): Splits tax 50/50 into CGST (Central) and SGST (State).
 * - Different states (Interstate): Applies 100% of tax as IGST (Integrated).
 * - Applies discount proportion (`discountRatio`) so customers only pay tax on discounted prices.
 * - Aggregates item-level taxes into order-level summary totals.
 */
export const calculateEnhancedGSTForCheckout = async (
  items: CheckoutItem[],
  buyerLocation: string,
  sellerLocation?: string,
  discountRatio: number = 1
): Promise<{
  items: (CheckoutItem & EnhancedGSTCalculation)[];
  summary: {
    subtotal: number;
    totalCGST: number;
    totalSGST: number;
    totalIGST: number;
    totalTax: number;
    grandTotal: number;
    taxType: 'INTRASTATE' | 'INTERSTATE';
    averageGSTRate: number;
  };
}> => {
  const buyerState = mapLocationToStateCode(buyerLocation);

  const fallbackSellerState = mapLocationToStateCode(sellerLocation || 'UP');

  logger.info('GST Calculation Debug:');
  logger.info('- Buyer Location:', buyerLocation, '-> State Code:', buyerState);
  logger.info('- Fallback Seller Location:', sellerLocation, '-> State Code:', fallbackSellerState);

  const sellerStateCache = new Map<string, string>();

  const enhancedItems: (CheckoutItem & EnhancedGSTCalculation)[] = [];

  for (const item of items) {
    try {

      const rawSellerState = await resolveSellerState(
        item.sellerEmail,
        sellerStateCache,
        fallbackSellerState
      );
      const sellerState = mapLocationToStateCode(rawSellerState);
      const isIntrastate = buyerState === sellerState;

      logger.info(
        `- Item "${item.productId}": seller=${sellerState} buyer=${buyerState}`,
        `→ ${isIntrastate ? 'INTRASTATE (CGST+SGST)' : 'INTERSTATE (IGST)'}`
      );

      const product = await Product.findById(item.productId);
      if (!product) continue;

      let gstRate: number | undefined = product.gstRate;
      let hsnCode: string | undefined = product.hsnCode;

      if ((gstRate === undefined || gstRate === null) && product.category) {
        try {
          const category = await Category.findOne({ name: product.category });
          if (category && category.gstRate !== undefined) {
            gstRate = category.gstRate;
            hsnCode = hsnCode || category.hsnCode;
          }
        } catch {
          // ignore
        }
      }

      if ((gstRate === undefined || gstRate === null) && hsnCode) {
        gstRate = await getGSTRateByHSN(hsnCode);
      }

      if (gstRate === undefined || gstRate === null) {
        gstRate = getCategoryBasedGSTRate(product.category || product.name || '');
      }

      if (gstRate === undefined || gstRate === null) {
        gstRate = 18;
      }

      hsnCode = hsnCode || getDefaultHSNByCategory(product.category || '');

      const itemPrice = (item.finalPrice ?? item.price) * discountRatio;
      const taxableValue = itemPrice * item.quantity;

      const gstCalculation = await GSTServices.calculateGST(
        taxableValue,
        buyerState,
        sellerState,
        gstRate
      );

      enhancedItems.push({
        ...item,
        subtotal: taxableValue,
        cgst: gstCalculation.cgst,
        sgst: gstCalculation.sgst,
        igst: gstCalculation.igst,
        totalTax: gstCalculation.totalTax,
        totalAmount: gstCalculation.totalAmount,
        taxType: isIntrastate ? 'INTRASTATE' : 'INTERSTATE',
        gstRate,
        hsnCode,
        taxableValue,
      });
    } catch (error) {
      logger.error('GST calculation failed for item', item.productId, error);
      continue;
    }
  }

  const summary = enhancedItems.reduce(
    (acc, item) => ({
      subtotal: acc.subtotal + item.subtotal,
      totalCGST: acc.totalCGST + item.cgst,
      totalSGST: acc.totalSGST + item.sgst,
      totalIGST: acc.totalIGST + item.igst,
      totalTax: acc.totalTax + item.totalTax,
      grandTotal: acc.grandTotal + item.totalAmount,

      taxType: (acc.taxType === 'INTRASTATE' && item.taxType === 'INTRASTATE'
        ? 'INTRASTATE'
        : 'INTERSTATE') as 'INTRASTATE' | 'INTERSTATE',
      averageGSTRate: acc.averageGSTRate + item.gstRate * item.subtotal,
    }),
    {
      subtotal: 0,
      totalCGST: 0,
      totalSGST: 0,
      totalIGST: 0,
      totalTax: 0,
      grandTotal: 0,
      taxType: 'INTRASTATE' as 'INTRASTATE' | 'INTERSTATE',
      averageGSTRate: 0,
    }
  );

  summary.averageGSTRate =
    summary.subtotal > 0 ? summary.averageGSTRate / summary.subtotal : 18;

  logger.info('GST Summary:', {
    subtotal: summary.subtotal,
    totalCGST: summary.totalCGST,
    totalSGST: summary.totalSGST,
    totalIGST: summary.totalIGST,
    totalTax: summary.totalTax,
    taxType: summary.taxType,
  });

  return { items: enhancedItems, summary };
};

/**
 * Maps common product categories to standard Indian GST tax rate slabs:
 * - Books / Education: 0%
 * - Gold / Jewelry: 3%
 * - Essentials / Food / Medical: 5%
 * - Apparel / Textiles / Footwear: 12%
 * - Electronics / Standard Goods: 18% (default)
 * - Luxury / Automotive: 28%
 */
export const getCategoryBasedGSTRate = (category: string): number => {
  const categoryGSTRates: Record<string, number> = {

    'textbook': 0, 'educational book': 0, 'study material': 0,

    'food': 5, 'groceries': 5, 'medicines': 5, 'medical': 5,
    'healthcare': 5, 'books': 5, 'education': 5,

    'gold': 3, 'jewelry': 3, 'jewellery': 3,
    'ring': 3, 'necklace': 3, 'bracelet': 3,

    'clothing': 12, 'textiles': 12, 'footwear': 12,
    'furniture': 12, 'home': 12,

    'electronics': 18, 'mobile': 18, 'computer': 18, 'laptop': 18,
    'gadgets': 18, 'watches': 18, 'cosmetics': 18, 'beauty': 18,

    'luxury': 28, 'automobile': 28, 'car': 28, 'tobacco': 28, 'alcohol': 28,
  };

  if (!category || category.trim() === '') {
    return 18;
  }

  const normalized = category.trim().toLowerCase();

  if (categoryGSTRates[normalized] !== undefined) {
    return categoryGSTRates[normalized];
  }

  for (const [key, rate] of Object.entries(categoryGSTRates)) {
    if (normalized.includes(key) || (normalized.length >= 3 && key.includes(normalized))) {
      return rate;
    }
  }

  return 18;
};

/**
 * Provides a fallback 4-digit HSN (Harmonized System of Nomenclature) code based on category
 * if a specific product does not have an explicit HSN code entered by the seller.
 */
export const getDefaultHSNByCategory = (category: string): string => {
  if (!category || category.trim() === '') {
    return '9999';
  }

  const categoryHSNCodes: Record<string, string> = {
    'electronics': '8518', 'mobile': '8517', 'computer': '8471',
    'laptop': '8471', 'clothing': '6109', 'textiles': '5208',
    'footwear': '6403', 'jewelry': '7113', 'jewellery': '7113',
    'watches': '9102', 'cosmetics': '3304', 'beauty': '3304',
    'books': '4901', 'food': '2106', 'medicines': '3004',
    'furniture': '9403', 'home': '9403',
  };

  const normalized = category.trim().toLowerCase();

  if (categoryHSNCodes[normalized]) return categoryHSNCodes[normalized];

  for (const [key, hsn] of Object.entries(categoryHSNCodes)) {
    if (normalized.includes(key) || (normalized.length >= 3 && key.includes(normalized))) {
      return hsn;
    }
  }

  return '9999'; 
};

/**
 * Calculates GST on shipping and delivery charges.
 * Uses service HSN code 996519 (Goods transport/courier services) at standard 18%.
 */
export const calculateDeliveryGST = async (
  deliveryAmount: number,
  buyerState: string,
  sellerState: string,
  deliveryGSTRate: number = 18
): Promise<EnhancedGSTCalculation> => {
  const buyerCode = mapLocationToStateCode(buyerState);
  const sellerCode = mapLocationToStateCode(sellerState);

  // deliveryAmount is the taxable base (e.g. ₹120) on which GST is added
  const taxableValue = deliveryAmount;

  const gstCalculation = await GSTServices.calculateGST(
    taxableValue,
    buyerCode,
    sellerCode,
    deliveryGSTRate
  );

  return {
    subtotal: deliveryAmount,
    cgst: gstCalculation.cgst,
    sgst: gstCalculation.sgst,
    igst: gstCalculation.igst,
    totalTax: gstCalculation.totalTax,
    totalAmount: deliveryAmount + gstCalculation.totalTax,
    taxType: gstCalculation.taxType,
    gstRate: deliveryGSTRate,
    hsnCode: '996519', // Courier/delivery services HSN
    taxableValue,
  };
};

export default {
  calculateEnhancedGSTForCheckout,
  calculateDeliveryGST,
  mapLocationToStateCode,
  getCategoryBasedGSTRate,
  getDefaultHSNByCategory,
};