import { Request, Response } from "express";
import * as NewsletterService from "./newsletter.service";

/**
 * Handles incoming newsletter subscription requests.
 * Validates the email in `req.body.email` and registers the subscriber,
 * returning HTTP 201 Created on success or HTTP 400 Bad Request on duplicate/invalid input.
 */
export const subscribe = async (req: Request, res: Response) => {
	try {
		const { email } = req.body;

		if (!email) {
			return res.status(400).json({ message: "Email is required!" });
		}

		const result = await NewsletterService.subscribeToNewsletter(email);

		res.status(201).json({
			message: "Subscribed successfully! 🎉",
			data: result,
		});
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ message: error.message });
	}
};

/**
 * Fetches the complete list of newsletter subscribers for admin reporting.
 * Authenticated via admin middleware; returns HTTP 200 OK with subscriber records.
 */
export const getSubscribers = async (req: Request, res: Response) => {
	try {
		const subscribers = await NewsletterService.getAllSubscribers();
		res.status(200).json({ data: subscribers });
	} catch  {
		res.status(500).json({ message: "Failed to fetch subscribers!" });
	}
};

/**
 * Processes an unsubscription request via direct security token.
 * Reads `req.body.token` and permanently removes the corresponding subscriber,
 * ensuring compliance with anti-spam laws without requiring user login.
 */
export const unsubscribe = async (req: Request, res: Response) => {
	try {
		const { token } = req.body;

		if (!token) {
			return res.status(400).json({ message: "Token is required!" });
		}

		await NewsletterService.unsubscribeFromNewsletter(token);

		res.status(200).json({ message: "Unsubscribed successfully" });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ message: error.message });
	}
};
