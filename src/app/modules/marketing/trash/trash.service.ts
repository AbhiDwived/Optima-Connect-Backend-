import { Types } from 'mongoose';
import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { TrashRecord } from './trash.model';
import { ITrashRecord, TTrashEntityType } from './trash.interface';
import { Keyword } from '../keyword/keyword.model';
import { Backlink } from '../backlink/backlink.model';
import { ReportTemplate } from '../report/report.model';
import { LocalListing } from '../localSeo/localSeo.model';
import { Competitor } from '../competitor/competitor.model';
import { ContentItem } from '../contentItem/contentItem.model';
import { Lead } from '../lead/lead.model';
import { Campaign } from '../campaign/campaign.model';

/**
 * Standard retention period (in days) before soft-deleted entities are purged.
 */
const RETENTION_DAYS = 30;

/**
 * Restoration dispatcher mapping each entity type to its respective model creation handler.
 * Recreates the deleted document in its primary collection from the preserved snapshot.
 */
const restoreHandlers: Record<TTrashEntityType, (snapshot: Record<string, unknown>) => Promise<unknown>> = {
  keyword: (snapshot) => Keyword.create(snapshot),
  backlink: (snapshot) => Backlink.create(snapshot),
  reportTemplate: (snapshot) => ReportTemplate.create(snapshot),
  localListing: (snapshot) => LocalListing.create(snapshot),
  competitor: (snapshot) => Competitor.create(snapshot),
  contentItem: (snapshot) => ContentItem.create(snapshot),
  lead: (snapshot) => Lead.create(snapshot),
  campaign: (snapshot) => Campaign.create(snapshot),
};

/**
 * Archives a deleted marketing document to the trash collection.
 * 
 * Sets a purge deadline 30 days into the future and preserves the full
 * state snapshot alongside audit trails of who executed the delete.
 * 
 * @param entityType Category of entity being trashed
 * @param entityLabel Human-friendly display label (e.g. keyword name, campaign title)
 * @param snapshot Complete JSON state of the document prior to deletion
 * @param deletedBy ObjectId of the deleting user
 * @param deletedByName Display name or email of the deleting user
 * @returns The newly created trash record
 */
const moveToTrash = async (
  entityType: TTrashEntityType,
  entityLabel: string,
  snapshot: Record<string, unknown>,
  deletedBy?: Types.ObjectId | string,
  deletedByName?: string
): Promise<ITrashRecord> => {
  const purgeAt = new Date();
  purgeAt.setDate(purgeAt.getDate() + RETENTION_DAYS);

  return await TrashRecord.create({
    entityType,
    entityLabel,
    snapshotJson: snapshot,
    deletedBy,
    deletedByName,
    purgeAt,
  });
};

/**
 * Permanently removes un-restored trash records that have exceeded their retention window.
 * 
 * @returns Number of expired records permanently deleted
 */
const purgeExpired = async (): Promise<number> => {
  const result = await TrashRecord.deleteMany({
    purgeAt: { $lt: new Date() },
    restoredAt: null,
  });
  return result.deletedCount ?? 0;
};

/**
 * Retrieves all currently recoverable trash items.
 * Cleans up expired items first to ensure caller receives only valid, restorable records.
 * 
 * @returns List of active trash records ordered by deletion date (newest first)
 */
const getTrash = async (): Promise<ITrashRecord[]> => {
  await purgeExpired();
  return await TrashRecord.find({ restoredAt: null }).sort({ deletedAt: -1 });
};

/**
 * Restores a previously soft-deleted item back to its primary collection.
 * 
 * Validations:
 * - Checks existence of the trash record.
 * - Confirms the record hasn't already been restored.
 * - Verifies the purge deadline hasn't elapsed.
 * 
 * Operations:
 * - Strips MongoDB internal keys (_id, __v) from the snapshot to avoid key collisions.
 * - Re-creates the document in its native collection via restoreHandlers.
 * - Sets 'restoredAt' timestamp on the trash record to prevent duplicate restorations.
 * 
 * @param id Database ID of the trash record
 * @returns The restored document in its native collection
 */
const restore = async (id: string): Promise<unknown> => {
  const record = await TrashRecord.findById(id);
  if (!record) {
    throw new AppError(httpStatus.NOT_FOUND, 'Trash record not found');
  }
  if (record.restoredAt) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Record already restored');
  }
  if (record.purgeAt < new Date()) {
    throw new AppError(httpStatus.BAD_REQUEST, 'This record has already been purged');
  }

  const snapshot = { ...record.snapshotJson };
  delete snapshot._id;
  delete snapshot.__v;

  const restored = await restoreHandlers[record.entityType](snapshot);
  record.restoredAt = new Date();
  await record.save();

  return restored;
};

export const TrashService = {
  moveToTrash,
  purgeExpired,
  getTrash,
  restore,
};

