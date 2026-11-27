import express from "express";
import { submitContact, getContacts, deleteContact } from "./contact.controller";
import { auth } from "../../middlewares/auth";
import { USER_ROLE } from "../user/user.constants";
import { contactFormRateLimiter } from "../../middlewares/rateLimiter";

const router = express.Router();

/**
 * POST /
 * Allowed roles: Public (unauthenticated visitors and customers).
 * Action: Submits an inquiry, sends notification/acknowledgment emails, and captures a marketing lead.
 */
router.post("/", contactFormRateLimiter, submitContact);

/**
 * GET /
 * Allowed roles: Admin only (USER_ROLE.admin).
 * Action: Retrieves all customer contact form messages for admin review.
 */
router.get("/", auth(USER_ROLE.admin), getContacts);

/**
 * DELETE /:id
 * Allowed roles: Admin only (USER_ROLE.admin).
 * Action: Deletes a specific contact form message from the database.
 */
router.delete("/:id", auth(USER_ROLE.admin), deleteContact);

export const ContactRoutes = router;

