import { HSN } from './hsn.model';

/**
 * Validates whether an HSN code exists and is currently active in the database.
 * Returns validation boolean along with statutory GST tax rate and commodity description.
 */
export const validateHSNCode = async (hsnCode: string) => {
  const hsn = await HSN.findOne({ hsnCode, isActive: true });
  return hsn ? { valid: true, gstRate: hsn.gstRate, description: hsn.description } : { valid: false };
};

/**
 * Resolves the statutory GST tax rate percentage for a given HSN code.
 * Defaults to the standard 18% GST rate if the code is not found or inactive.
 */
export const getGSTRateByHSN = async (hsnCode: string) => {
  const hsn = await HSN.findOne({ hsnCode, isActive: true });
  return hsn?.gstRate || 18; 
};