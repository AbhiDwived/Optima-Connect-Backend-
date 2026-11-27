import express from "express";
import { GSTController } from "./gst.controller";
import { auth } from "../../middlewares/auth";

const router = express.Router();

/**
 * POST /api/gst/calculate
 * Calculate intra-state (CGST + SGST) vs inter-state (IGST) tax breakdown for checkout line items.
 * Publicly accessible during order configuration.
 */
router.post("/calculate", GSTController.calculateGST);

/**
 * GET /api/gst/monthly-report
 * Retrieve monthly tax report aggregated by jurisdiction.
 * Restricted to administrators (platform-wide) and sellers (scoped to their own orders).
 */
router.get("/monthly-report", auth('admin', 'seller'), GSTController.getMonthlyReport);

/**
 * GET /api/gst/export-csv
 * Export a government-compliant CSV report of tax liabilities for GSTR-1 and GSTR-3B filing.
 * Restricted to administrators and sellers.
 */
router.get("/export-csv", auth('admin', 'seller'), GSTController.exportTaxCSV);

/**
 * GET /api/gst/breakdown/:orderId
 * Retrieve itemized GST breakdown for a specific order.
 * Accessible to the order's buyer, participating sellers, and administrators.
 */
router.get("/breakdown/:orderId", auth('admin', 'seller', 'user'), GSTController.getTaxBreakdown);

/**
 * POST /api/gst/generate-report
 * Manually trigger the scheduled monthly tax report compilation cron job for a specific month and year.
 * Restricted strictly to administrators.
 */
router.post("/generate-report", auth('admin'), GSTController.generateManualReport);

/**
 * POST /api/gst/seed-gst
 * Seed or update statutory Indian GST tax rates across all 36 states and union territories.
 * Restricted strictly to administrators.
 */
router.post("/seed-gst", auth('admin'), GSTController.seedGSTData);

export const GSTRoutes = router;