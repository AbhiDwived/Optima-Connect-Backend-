import { Request, Response } from "express";
import { sendContactEmail } from "./contact.service";
import { ContactModel } from "./contact.model";
import { LeadService } from "../marketing/lead/lead.service";
import logger from '../../utils/logger';

/**
 * Controller: Handles public contact form submissions from website visitors.
 * 
 * Flow:
 * 1. Validates required fields (`name`, `email`, `message`).
 * 2. Persists the contact record in MongoDB.
 * 3. Triggers asynchronous transactional emails (admin alert + user acknowledgment).
 * 4. Ingests the contact inquiry directly into the marketing CRM lead pipeline (`LeadService.createFromContact`)
 *    capturing marketing attribution metadata (`utmSource`, `utmMedium`, `utmCampaign`, `referrer`).
 */
export const submitContact = async (req: Request, res: Response) => {
  try {
    const { name, email, phone, message, utmSource, utmMedium, utmCampaign, referrer } = req.body;

    if (!name || !email || !message) {
      return res.status(400).json({ message: "All fields are required." });
    }

    const contact = await ContactModel.create({ name, email, phone, message });

    sendContactEmail(name, email, message, phone).catch((err) =>
      logger.error("Contact email failed:", err?.message)
    );

    LeadService.createFromContact(contact, { utmSource, utmMedium, utmCampaign, referrer }).catch((err) =>
      logger.error("Lead creation from contact failed:", err?.message)
    );

    res.status(200).json({ message: "Your message has been sent successfully!" });
  } catch (error: unknown) {
    logger.error("Contact form error:", (error as Error | undefined)?.message || error);
    res.status(500).json({ message: "Failed to send message. Please try again." });
  }
};

/**
 * Controller: Retrieves all contact form submissions for administrator review.
 * Sorted in reverse chronological order (newest inquiries first).
 */
export const getContacts = async (req: Request, res: Response) => {
  try {
    const contacts = await ContactModel.find().sort({ createdAt: -1 });
    res.status(200).json({ data: contacts });
  } catch  {
    res.status(500).json({ message: "Failed to fetch contacts." });
  }
};

/**
 * Controller: Permanently deletes a contact form message.
 * Parameter: `req.params.id`.
 */
export const deleteContact = async (req: Request, res: Response) => {
  try {
    await ContactModel.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: "Deleted successfully." });
  } catch  {
    res.status(500).json({ message: "Failed to delete contact." });
  }
};

