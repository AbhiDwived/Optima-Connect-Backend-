import { Types } from 'mongoose';

// Status defining whether the category is visible on the marketplace
export type TCategoryStatus = 'active' | 'inactive';

// Represents a product catalog category with imagery and tax settings
export interface TCategory {
	name: string;                
	slug: string;                
	image?: string;              
	bannerImage?: string;        
	description?: string;        
	isFeatured?: boolean;        
	status?: TCategoryStatus;    
	// Harmonized System of Nomenclature (HSN) code for India GST tax classification
	hsnCode?: string;            
	// Default GST tax rate percentage applied to products in this category
	gstRate?: number;            
	// Two-level tree: main categories have isMainCategory=true; sub-categories point to their main
	isMainCategory?: boolean;
	parentCategory?: Types.ObjectId | null;
	// Admin or seller user who created the category
	createdBy?: Types.ObjectId;  
	// User who last updated the category
	updatedBy?: Types.ObjectId;  
}
