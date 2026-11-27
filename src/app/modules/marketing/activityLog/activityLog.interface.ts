import { Types } from 'mongoose';

/**
 * Supported marketing functional modules tracked by the activity log.
 */
export type TActivityModule =
  | 'seo-tasks'
  | 'keywords'
  | 'traffic'
  | 'backlinks'
  | 'reports'
  | 'technical-seo'
  | 'local-seo'
  | 'marketplace-seo'
  | 'geo-ai'
  | 'competitors'
  | 'content'
  | 'crm'
  | 'events'
  | 'campaigns'
  | 'settings';

/**
 * Interface representing an immutable marketing audit log entry.
 * Captures user mutations, delta states (previousValue vs newValue), and contextual actors.
 */
export interface IActivityLogEntry {
  _id?: string;

  /** Functional marketing module where mutation took place */
  module: TActivityModule;

  /** Action descriptor (e.g., 'create', 'update', 'delete', 'restore') */
  action: string;

  /** Domain entity type affected (e.g., 'Keyword', 'Campaign', 'SeoTask') */
  entityType: string;

  /** Document ID of affected entity */
  entityId?: string;

  /** Human-readable event summary */
  summary: string;

  /** State snapshot prior to mutation */
  previousValue?: unknown;

  /** State snapshot after mutation */
  newValue?: unknown;

  /** User ID of the marketing operator */
  actorId?: Types.ObjectId;

  /** User display name of the marketing operator */
  actorName?: string;

  /** Creation timestamp */
  createdAt?: Date;
}
