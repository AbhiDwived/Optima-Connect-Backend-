import { CartActivity } from './cartActivity.model';

// Updates the user's cart activity timestamp to now and resets reminderSentAt to null.
// Resetting reminderSentAt to null ensures that if the user abandons their cart again later,
// the automated reminder job will know to send a fresh notification.
export const pingCartActivity = async (userId: string) => {
	await CartActivity.findOneAndUpdate(
		{ user: userId },
		{ user: userId, lastActivityAt: new Date(), reminderSentAt: null, reminderStage: 0 },
		{ upsert: true }
	);
};
