
/**
 * Standard Indian Goods and Services Tax (GST) rate slabs (in percentages).
 * Slabs range from 0% (exempt essential goods) to 28% (demerit and luxury goods).
 */
export const GST_RATES = {
  EXEMPT: 0,
  ESSENTIAL: 5,
  STANDARD: 12,
  LUXURY: 18,
  SIN: 28
};

/**
 * Regular expression validating statutory 15-character Indian GSTINs:
 * - 2 digits: State code prefix (e.g. 27 for Maharashtra, 07 for Delhi)
 * - 10 characters: Business PAN (5 uppercase letters, 4 digits, 1 letter)
 * - 1 character: Entity registration counter (1-9, A-Z)
 * - 1 letter: Default character 'Z'
 * - 1 character: Checksum validation digit (0-9, A-Z)
 */
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/**
 * 2-digit statutory numeric state code mapping for Indian states and Union Territories.
 * Extracted from the first two digits of a company's GSTIN to determine place of supply.
 */
export const STATE_CODES = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab',
  '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi',
  '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur',
  '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam',
  '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh', '24': 'Gujarat', '27': 'Maharashtra',
  '29': 'Karnataka', '32': 'Kerala', '33': 'Tamil Nadu', '36': 'Telangana'
};

/**
 * Validates whether an entered tax string adheres to the statutory 15-character GSTIN format.
 */
export const validateGSTIN = (gstin: string): boolean => GSTIN_REGEX.test(gstin);

/**
 * Extracts the 2-digit state code prefix from a 15-character GSTIN.
 */
export const getStateFromGSTIN = (gstin: string): string => gstin.substring(0, 2);

/**
 * Determines whether a transaction is intrastate (within the same state)
 * or interstate (between two different states).
 */
export const isIntrastate = (sellerState: string, buyerState: string): boolean => 
  sellerState === buyerState;

/**
 * Calculates statutory Indian GST tax components based on trade geography:
 * - Intrastate trade: Split equally into Central GST (CGST) and State GST (SGST), with IGST = 0.
 * - Interstate trade: Applied as Integrated GST (IGST) in full, with CGST = 0 and SGST = 0.
 */
export const calculateGSTComponents = (amount: number, rate: number, isIntrastate: boolean) => {
  if (isIntrastate) {
    const cgst = (amount * rate) / 200;
    const sgst = (amount * rate) / 200;
    return { cgst, sgst, igst: 0, total: cgst + sgst };
  } else {
    const igst = (amount * rate) / 100;
    return { cgst: 0, sgst: 0, igst, total: igst };
  }
};

/**
 * Rounds fractional currency amounts to 2 decimal places (paise precision) for invoice compliance.
 */
export const formatGSTNumber = (amount: number): number => 
  Math.round(amount * 100) / 100;

/**
 * Fallback rate resolver returning the statutory GST rate percentage for standard product categories.
 * Defaults to standard 18% GST if the category is unspecified or unmapped.
 */
export const getGSTRateByCategory = (category: string): number => {
  const categoryRates: Record<string, number> = {
    'food': 5,
    'clothing': 12,
    'electronics': 18,
    'luxury': 28,
    'books': 0,
    'medicines': 5
  };
  return categoryRates[category.toLowerCase()] || 18;
};