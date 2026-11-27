import bcryptjs from "bcryptjs";

// Compares a plain text password with the bcrypt hash stored in the database.
// Returns false safely if either value is missing or invalid to prevent server crashes.
export const isPasswordMatched = async (
	plainPassword?: string | null,
	hashedPassword?: string | null
): Promise<boolean> => {
	if (
		!plainPassword ||
		!hashedPassword ||
		typeof plainPassword !== "string" ||
		typeof hashedPassword !== "string"
	) {
		return false;
	}
	try {
		const isMatched = await bcryptjs.compare(plainPassword, hashedPassword);
		return isMatched;
	} catch  {
		return false;
	}
};