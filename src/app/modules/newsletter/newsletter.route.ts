
import express from "express";
import * as NewsletterController from "./newsletter.controller";
import { auth } from "../../middlewares/auth";
import { USER_ROLE } from "../user/user.constants";

const router = express.Router();

/**
 * POST /api/v1/newsletter/subscribe
 * Public endpoint allowing store visitors to subscribe to marketing newsletters.
 * Sends an automated confirmation email with welcome incentive and direct unsubscribe link.
 */
router.post("/subscribe", NewsletterController.subscribe);

/**
 * POST /api/v1/newsletter/unsubscribe
 * Public endpoint allowing users to unsubscribe using their unique unsubscribe token.
 * Permanently deletes the subscription and dispatches an unsubscription acknowledgment email.
 */
router.post("/unsubscribe", NewsletterController.unsubscribe);

/**
 * GET /api/v1/newsletter/subscribers
 * Retrieves all active newsletter subscribers sorted by subscription date descending.
 * Restricted to authenticated administrators ('admin' role).
 */
router.get("/subscribers", auth(USER_ROLE.admin), NewsletterController.getSubscribers);

export const NewsLetterRoute = router;
