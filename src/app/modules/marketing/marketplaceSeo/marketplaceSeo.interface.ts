import { Types } from 'mongoose';

/**
 * High-impact eCommerce marketplace layout surfaces:
 * - 'category': Core catalog category taxonomy pages (e.g., /category/machinery)
 * - 'productTemplate': Standardized product detail page templates
 * - 'sellerProfile': Multi-vendor storefront landing pages
 */
export type TSurfaceType = 'category' | 'productTemplate' | 'sellerProfile';

/** Search engine indexation directive status */
export type TIndexingStatus = 'indexed' | 'noindex' | 'pending';

/** Schema.org structured data coverage status */
export type TSchemaStatus = 'implemented' | 'partial' | 'missing';

/** Operational prioritization tier */
export type TSurfacePriority = 'Critical' | 'High' | 'Medium' | 'Low';

/**
 * Interface representing a tracked marketplace SEO surface.
 * Enables granular audit and governance across multi-vendor marketplace templates.
 */
export interface IMarketplaceSurface {
  _id?: string;
  /** Template classification */
  surfaceType: TSurfaceType;
  /** Descriptive name or template title */
  label: string;
  /** Canonical or sample page URL */
  url?: string;
  /** Search bot indexing status */
  indexingStatus: TIndexingStatus;
  /** Schema.org structured data status */
  schemaStatus: TSchemaStatus;
  /** Responsible team member or role */
  owner?: string;
  /** Execution priority */
  priority?: TSurfacePriority;
  /** Reference identifier to corresponding SEO roadmap task */
  taskRef?: string;
  /** Technical implementation remarks */
  notes?: string;
  /** User who registered this surface */
  createdBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

