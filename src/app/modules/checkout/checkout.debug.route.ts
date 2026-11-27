import express, { NextFunction, Request, Response } from "express";
import { CheckoutController } from "./checkout.controller";
import authenticate from "../../middlewares/authenticate";
import adminMiddleware from "../../middlewares/adminAuthorization";
import config from "../../config";

const router = express.Router();

/**
 * Security guard: Prevents internal diagnostic endpoints from being accessible in production.
 * Returns 404 Not Found if NODE_ENV is set to 'production'.
 */
const blockInProduction = (req: Request, res: Response, next: NextFunction) => {
  if (config.NODE_ENV === "production") {
    return res.status(404).json({ success: false, message: "Not found" });
  }
  next();
};

/**
 * POST /debug-shiprocket
 * Allowed roles: Authenticated admin only in non-production environments.
 * Action: Tests connectivity and payload structures for Shiprocket shipping API.
 */
router.post("/debug-shiprocket", blockInProduction, authenticate, adminMiddleware, CheckoutController.debugShiprocketIntegration);

export const CheckoutDebugRoutes = router;