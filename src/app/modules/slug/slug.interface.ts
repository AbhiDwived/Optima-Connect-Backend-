import { Types } from 'mongoose';

/**
 * Interface representing a taxonomy Slug document in Optima Connect.
 *
 * Slugs provide SEO-friendly URL paths and structured catalog navigation hierarchy.
 * They allow products and categories to be grouped under canonical, search-engine
 * optimized URL segments (e.g. '/industrial-tools') with optional nested sub-slugs.
 */
export interface TSlug {
  /** Unique MongoDB document identifier */
  _id?: Types.ObjectId;

  /** Human-readable display label for the taxonomy segment (e.g., 'Power Tools') */
  name: string;

  /** Lowercased, URL-safe slug string generated from name (e.g., 'power-tools') */
  slug: string;

  /** Optional SEO description or category introduction for landing pages */
  description?: string;

  /** Array of nested sub-slug keys or secondary routing identifiers */
  innerSlugs?: string[];

  /** User ID of the administrator or seller who authored this taxonomy node */
  createdBy?: Types.ObjectId;

  /** Whether this slug is active and visible in public storefront navigation menus */
  status?: boolean;

  /** Timestamp when the slug record was created */
  createdAt?: Date;

  /** Timestamp when the slug record was last modified */
  updatedAt?: Date;
}