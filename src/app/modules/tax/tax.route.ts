import { Router } from "express";
import { TaxControllers } from "./tax.controller";
import { auth } from "../../middlewares/auth";
import { USER_ROLE } from "../user/user.constants";

const router = Router();

/**
 * POST /api/tax/calculate
 * Calculate tax breakdown for a subtotal based on a regional tax code.
 * Publicly accessible during checkout.
 */
router.post("/calculate", TaxControllers.calculateTax);

/**
 * POST /api/tax/invoice/generate
 * Generate a PDF invoice for an order and persist invoice record in database.
 * Restricted to authenticated sellers and administrators.
 */
router.post("/invoice/generate", auth(USER_ROLE.seller, USER_ROLE.admin), TaxControllers.generateInvoice);

/**
 * GET /api/tax/reports
 * Retrieve aggregated tax liabilities by region within a date range.
 * Restricted to authenticated sellers (own orders) and administrators (global/per-seller).
 */
router.get("/reports", auth(USER_ROLE.seller, USER_ROLE.admin), TaxControllers.getTaxReports);

/**
 * POST /api/tax/regions
 * Register a new tax region code, tax rate, and split components.
 * Restricted strictly to platform administrators.
 */
router.post("/regions", auth(USER_ROLE.admin), TaxControllers.createTaxRegion);

/**
 * GET /api/tax/regions
 * Retrieve list of all active tax regions and rates.
 * Publicly accessible.
 */
router.get("/regions", TaxControllers.getTaxRegions);

export const TaxRoutes = router;