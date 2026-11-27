import { Types } from 'mongoose';

/**
 * Marketing entity types supported by the soft-delete trash system.
 * Any deletion of these items preserves their complete state in a snapshot
 * allowing for accidental deletion recovery within a retention window.
 */
export type TTrashEntityType =
  | 'keyword'
  | 'backlink'
  | 'reportTemplate'
  | 'localListing'
  | 'competitor'
  | 'contentItem'
  | 'lead'
  | 'campaign';

/**
 * Data structure representing a soft-deleted marketing item.
 * 
 * Fields:
 * - 'entityType': The kind of document backed up in this trash entry.
 * - 'entityLabel': A readable identifier or title for UI presentation.
 * - 'snapshotJson': Complete JSON document representation before deletion.
 * - 'deletedBy' & 'deletedByName': Audit details of the user who deleted the item.
 * - 'deletedAt': Timestamp of deletion.
 * - 'purgeAt': Timestamp after which the record can be permanently deleted.
 * - 'restoredAt': Timestamp when the item was revived, or null if still deleted.
 */
export interface ITrashRecord {
  _id?: string;
  entityType: TTrashEntityType;
  entityLabel: string;
  snapshotJson: Record<string, unknown>;
  deletedBy?: Types.ObjectId;
  deletedByName?: string;
  deletedAt?: Date;
  purgeAt: Date;
  restoredAt?: Date | null;
}

