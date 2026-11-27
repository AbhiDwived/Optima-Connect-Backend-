import { Request, Response } from 'express';
import { HSN } from './hsn.model';
import { validateHSNCode } from './hsn.service';

/**
 * Controller handler to validate an HSN code.
 * Extracts hsnCode from request route parameters (req.params.hsnCode)
 * and returns whether the code is valid, its statutory GST rate, and commodity description.
 */
export const validateHSN = async (req: Request, res: Response) => {
  try {
    const { hsnCode } = req.params;
    const result = await validateHSNCode(hsnCode);
    res.json(result);
  } catch  {
    res.status(500).json({ error: 'HSN validation failed' });
  }
};

/**
 * Controller handler retrieving all active HSN codes.
 * Returns code, description, GST rate, and category for seller product onboarding dropdowns.
 */
export const getAllHSNCodes = async (req: Request, res: Response) => {
  try {
    const hsnCodes = await HSN.find({ isActive: true }).select('hsnCode description gstRate category');
    res.json(hsnCodes);
  } catch  {
    res.status(500).json({ error: 'Failed to fetch HSN codes' });
  }
};