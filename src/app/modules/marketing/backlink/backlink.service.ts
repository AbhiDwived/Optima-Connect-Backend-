import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { Backlink } from './backlink.model';
import { IBacklink } from './backlink.interface';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { TrashService } from '../trash/trash.service';

/**
 * Creates a new backlink record in the database and records an activity log entry.
 * Attaches user IDs for audit traceability.
 *
 * @param payload - Backlink fields (referringDomain, targetUrl, domainRating, etc.)
 * @param userId - ID of the creating user
 * @param userName - Display name or email of the creating user
 * @returns The newly created backlink document
 */
const createBacklink = async (
  payload: Partial<IBacklink>,
  userId?: string,
  userName?: string
): Promise<IBacklink> => {
  const backlink = await Backlink.create({
    ...payload,
    ...(userId && { createdBy: userId, updatedBy: userId }),
  });

  await ActivityLogService.logActivity({
    module: 'backlinks',
    action: 'created',
    entityType: 'backlink',
    entityId: backlink._id?.toString(),
    summary: `Added backlink from ${backlink.referringDomain}`,
    actorId: userId,
    actorName: userName,
  });

  return backlink;
};

/**
 * Retrieves all tracked backlinks matching filter criteria.
 * Supports status, linkType, and case-insensitive regex search against referring domain or target URL.
 *
 * @param filters - Query criteria
 * @returns Array of matching backlink documents ordered newest first
 */
const getAllBacklinks = async (filters: {
  status?: string;
  linkType?: string;
  search?: string;
}): Promise<IBacklink[]> => {
  const query: Record<string, unknown> = {};
  if (filters.status) query.status = filters.status;
  if (filters.linkType) query.linkType = filters.linkType;
  if (filters.search) {
    query.$or = [
      { referringDomain: { $regex: filters.search, $options: 'i' } },
      { targetUrl: { $regex: filters.search, $options: 'i' } },
    ];
  }
  return await Backlink.find(query).sort({ createdAt: -1 });
};

/**
 * Updates an existing backlink record.
 * Specifically monitors if status changed (e.g., from 'live' to 'toxic') to create
 * a high-priority statusChanged audit log entry with previous and new values.
 *
 * @param id - Backlink MongoDB document ID
 * @param payload - Updated backlink fields
 * @param userId - ID of the modifying user
 * @param userName - Name of the modifying user
 * @returns The updated backlink document
 */
const updateBacklink = async (
  id: string,
  payload: Partial<IBacklink>,
  userId?: string,
  userName?: string
): Promise<IBacklink> => {
  const backlink = await Backlink.findById(id);
  if (!backlink) {
    throw new AppError(httpStatus.NOT_FOUND, 'Backlink not found');
  }

  const previousStatus = backlink.status;
  Object.assign(backlink, payload, userId && { updatedBy: userId });
  await backlink.save();

  // Log status transitions specifically to track domain penalty/recovery cycles
  if (payload.status && payload.status !== previousStatus) {
    await ActivityLogService.logActivity({
      module: 'backlinks',
      action: 'statusChanged',
      entityType: 'backlink',
      entityId: backlink._id?.toString(),
      summary: `${backlink.referringDomain} status changed from ${previousStatus} to ${payload.status}`,
      previousValue: previousStatus,
      newValue: payload.status,
      actorId: userId,
      actorName: userName,
    });
  }

  return backlink;
};

/**
 * Moves a backlink to Trash before permanently removing it from the active database.
 * Protects against accidental link loss and preserves outreach records.
 *
 * @param id - Backlink MongoDB document ID
 * @param userId - ID of the deleting user
 * @param userName - Name of the deleting user
 */
const deleteBacklink = async (id: string, userId?: string, userName?: string): Promise<void> => {
  const backlink = await Backlink.findById(id);
  if (!backlink) {
    throw new AppError(httpStatus.NOT_FOUND, 'Backlink not found');
  }

  // Backup snapshot in Trash before deletion
  await TrashService.moveToTrash(
    'backlink',
    backlink.referringDomain,
    backlink.toObject() as unknown as Record<string, unknown>,
    userId,
    userName
  );
  await Backlink.findByIdAndDelete(id);

  await ActivityLogService.logActivity({
    module: 'backlinks',
    action: 'deleted',
    entityType: 'backlink',
    entityId: id,
    summary: `Moved backlink from ${backlink.referringDomain} to Trash`,
    actorId: userId,
    actorName: userName,
  });
};

/**
 * Generates Google Search Console compliant disavow text file content.
 * Queries all toxic and disavowed backlinks, extracts unique referring domains,
 * and formats each entry as 'domain:<domainName>'.
 *
 * @returns Plaintext string ready for upload to Google Disavow Tool
 */
const getDisavowExport = async (): Promise<string> => {
  const flagged = await Backlink.find({ status: { $in: ['toxic', 'disavowed'] } }).sort({
    referringDomain: 1,
  });
  const lines = [
    '# Disavow file generated by Optima Connect Marketing Dashboard',
    `# Generated ${new Date().toISOString()}`,
    ...flagged.map((b) => `domain:${b.referringDomain}`),
  ];
  return lines.join('\n');
};

/**
 * Computes high-level overview metrics across all tracked backlinks:
 * - Count of unique referring root domains
 * - Most recent Domain Rating (DR) snapshot and check timestamp
 * - Total count of toxic backlinks requiring attention
 * - Total count of lost backlinks
 *
 * @returns Summary KPIs object
 */
const getSummary = async () => {
  const backlinks = await Backlink.find();
  const referringDomains = new Set(backlinks.map((b) => b.referringDomain)).size;
  const dated = backlinks.filter((b) => b.domainRating !== undefined && b.checkedAt);
  const latestSnapshot = dated.sort(
    (a, b) => new Date(b.checkedAt!).getTime() - new Date(a.checkedAt!).getTime()
  )[0];
  const toxicCount = backlinks.filter((b) => b.status === 'toxic').length;
  const lostCount = backlinks.filter((b) => b.status === 'lost').length;

  return {
    referringDomains,
    latestDomainRating: latestSnapshot?.domainRating ?? null,
    latestCheckedAt: latestSnapshot?.checkedAt ?? null,
    toxicCount,
    lostCount,
  };
};

export const BacklinkService = {
  createBacklink,
  getAllBacklinks,
  updateBacklink,
  deleteBacklink,
  getDisavowExport,
  getSummary,
};

