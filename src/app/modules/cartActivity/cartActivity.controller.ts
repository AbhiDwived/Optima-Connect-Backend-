import { Request, Response } from 'express';
import { pingCartActivity } from './cartActivity.service';

// Handles cart activity heartbeat pings for the authenticated user (req.user._id)
export const handlePingCartActivity = async (req: Request, res: Response) => {
	const userId = req.user._id;
	try {
		await pingCartActivity(userId);
		res.status(200).json({ success: true });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(500).json({ success: false, message: error.message });
	}
};
