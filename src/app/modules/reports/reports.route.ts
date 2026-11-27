import { Router } from "express";
import { ReportsControllers } from "./reports.controller";
import { auth } from "../../middlewares/auth";
import { USER_ROLE } from "../user/user.constants";

const router = Router();

/**
 * GET /api/v1/reports/seller/tax
 * Retrieves statutory tax collection summary and monthly breakdown for the authenticated merchant.
 * Allowed Roles: 'seller'
 * Restrictions: Restricted to the calling seller's verified session; cannot inspect other merchants.
 */
router.get("/seller/tax", auth(USER_ROLE.seller), ReportsControllers.getSellerTaxReport);

/**
 * GET /api/v1/reports/admin/tax
 * Aggregates platform-wide tax collection metrics, state/region-wise distributions, and top merchants.
 * Allowed Roles: 'admin'
 * Restrictions: Platform administrators only; powers fiscal reconciliation and GST filing audits.
 */
router.get("/admin/tax", auth(USER_ROLE.admin), ReportsControllers.getAdminTaxReport);

/**
 * GET /api/v1/reports/compliance
 * Generates an automated statutory compliance audit reporting orders missing tax or invoices.
 * Allowed Roles: 'admin'
 * Restrictions: Restricted to administrators; provides real-time catalog and order compliance scoring.
 */
router.get("/compliance", auth(USER_ROLE.admin), ReportsControllers.getComplianceReport);

export const ReportsRoutes = router;