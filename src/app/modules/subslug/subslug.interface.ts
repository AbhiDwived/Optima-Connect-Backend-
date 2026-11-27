import { Types } from 'mongoose';

/**
 * Interface representing a second-tier SubSlug taxonomy document in Optima Connect.
 *
 * SubSlugs establish hierarchical nested navigation (e.g., Parent: 'Industrial Tools' -> SubSlug: 'Cutting Tools').
 * They allow secondary categorization while maintaining clean, SEO-friendly nested URLs.
 */
export interface TSubSlug {
  /** Unique MongoDB document identifier */
  _id?: Types.ObjectId;

  /** Human-readable display name for the sub-taxonomy node */
  name: string;

  /** Lowercased, URL-safe slug string scoped to its parent */
  slug: string;

  /** Optional SEO description or category introduction */
  description?: string;

  /** Reference to the parent primary taxonomy Slug document */
  parentSlug: Types.ObjectId;

  /** Tertiary sub-taxonomy tags or nested filter identifiers */
  innerSubSlugs?: string[];

  /** User ID of the administrator or seller who authored this node */
  createdBy?: Types.ObjectId;

  /** Whether this sub-taxonomy node is visible in storefront navigation */
  status?: boolean;

  /** Timestamp when the subslug was created */
  createdAt?: Date;

  /** Timestamp when the subslug was last updated */
  updatedAt?: Date;
}