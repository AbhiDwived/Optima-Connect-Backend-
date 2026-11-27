import { Types } from 'mongoose';

// Represents an industrial brand or manufacturer profile
export interface TBrand {
	name: string;
	slug: string;
	logo?: string;
	description?: string;
	status?: 'active' | 'inactive';
	// Admin or seller user who created the brand
	createdBy?: Types.ObjectId;
	// User who last updated the brand
	updatedBy?: Types.ObjectId;
}