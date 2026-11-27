import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { Keyword } from './keyword.model';
import { IKeyword } from './keyword.interface';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { TrashService } from '../trash/trash.service';

/**
 * Creates a new tracked keyword in the database and records an activity log entry.
 * Links creator and modifier user IDs when provided.
 *
 * @param payload - Keyword data properties including term, intent, and initial SERP stats
 * @param userId - ID of the authenticated user performing the creation
 * @param userName - Display name or email of the actor for audit logs
 * @returns The newly created keyword document
 */
const createKeyword = async (
  payload: Partial<IKeyword>,
  userId?: string,
  userName?: string
): Promise<IKeyword> => {
  const keyword = await Keyword.create({
    ...payload,
    ...(userId && { createdBy: userId, updatedBy: userId }),
  });

  await ActivityLogService.logActivity({
    module: 'keywords',
    action: 'created',
    entityType: 'keyword',
    entityId: keyword._id?.toString(),
    summary: `Added keyword "${keyword.term}"`,
    actorId: userId,
    actorName: userName,
  });

  return keyword;
};

/**
 * Fetches all tracked keywords filtered by search criteria.
 * Supports exact filters on intent, country, device, watchlist state,
 * as well as case-insensitive regex search against keyword term or target URL.
 *
 * @param filters - Query parameters for filtering
 * @returns List of keyword documents ordered newest first
 */
const getAllKeywords = async (filters: {
  intent?: string;
  country?: string;
  device?: string;
  search?: string;
  watchlist?: string;
}): Promise<IKeyword[]> => {
  const query: Record<string, unknown> = {};
  if (filters.intent) query.searchIntent = filters.intent;
  if (filters.country) query.country = filters.country;
  if (filters.device) query.device = filters.device;
  if (filters.watchlist === 'true') query.isWatchlisted = true;
  if (filters.search) {
    query.$or = [
      { term: { $regex: filters.search, $options: 'i' } },
      { targetUrl: { $regex: filters.search, $options: 'i' } },
    ];
  }
  return await Keyword.find(query).sort({ createdAt: -1 });
};

/**
 * Updates an existing keyword document and maintains ranking history.
 * If currentRank changes, automatically preserves the existing rank into previousRank
 * to maintain accurate historical delta metrics for SERP tracking.
 *
 * @param id - Keyword MongoDB document ID
 * @param payload - Updated keyword attributes
 * @param userId - ID of the user submitting the update
 * @param userName - Name of the user for the activity log
 * @returns The updated keyword document
 */
const updateKeyword = async (
  id: string,
  payload: Partial<IKeyword>,
  userId?: string,
  userName?: string
): Promise<IKeyword> => {
  const keyword = await Keyword.findById(id);
  if (!keyword) {
    throw new AppError(httpStatus.NOT_FOUND, 'Keyword not found');
  }

  // Preserve previous rank if current ranking position is being updated
  if (payload.currentRank !== undefined && payload.currentRank !== keyword.currentRank) {
    payload.previousRank = keyword.currentRank;
  }

  Object.assign(keyword, payload, userId && { updatedBy: userId });
  await keyword.save();

  await ActivityLogService.logActivity({
    module: 'keywords',
    action: 'updated',
    entityType: 'keyword',
    entityId: keyword._id?.toString(),
    summary: `Updated keyword "${keyword.term}"`,
    actorId: userId,
    actorName: userName,
  });

  return keyword;
};

/**
 * Toggles the isWatchlisted boolean flag on a keyword.
 * Enables marketing teams to spotlight priority keywords on dashboards without full edits.
 *
 * @param id - Keyword MongoDB document ID
 * @returns The updated keyword document
 */
const toggleWatchlist = async (id: string): Promise<IKeyword> => {
  const keyword = await Keyword.findById(id);
  if (!keyword) {
    throw new AppError(httpStatus.NOT_FOUND, 'Keyword not found');
  }
  keyword.isWatchlisted = !keyword.isWatchlisted;
  await keyword.save();
  return keyword;
};

/**
 * Moves a keyword to Trash before deleting it from the active keywords collection.
 * Ensures zero permanent data loss and logs the deletion action.
 *
 * @param id - Keyword MongoDB document ID
 * @param userId - ID of the user requesting deletion
 * @param userName - Name of the user for audit logging
 */
const deleteKeyword = async (id: string, userId?: string, userName?: string): Promise<void> => {
  const keyword = await Keyword.findById(id);
  if (!keyword) {
    throw new AppError(httpStatus.NOT_FOUND, 'Keyword not found');
  }

  // Backup snapshot in Trash before deletion
  await TrashService.moveToTrash(
    'keyword',
    keyword.term,
    keyword.toObject() as unknown as Record<string, unknown>,
    userId,
    userName
  );
  await Keyword.findByIdAndDelete(id);

  await ActivityLogService.logActivity({
    module: 'keywords',
    action: 'deleted',
    entityType: 'keyword',
    entityId: id,
    summary: `Moved keyword "${keyword.term}" to Trash`,
    actorId: userId,
    actorName: userName,
  });
};

/**
 * Bulk imports keyword records from an array of keyword objects.
 * Matches existing entries by exact case-insensitive term and targetUrl:
 * - Updates existing entries with incoming metrics.
 * - Creates new records for previously untracked combinations.
 *
 * @param rows - Array of keyword partial payloads
 * @param userId - ID of the importing user
 * @param userName - Name of the importing user
 * @returns Count of created and updated records
 */
const bulkImport = async (
  rows: Partial<IKeyword>[],
  userId?: string,
  userName?: string
): Promise<{ created: number; updated: number }> => {
  let created = 0;
  let updated = 0;

  for (const row of rows) {
    if (!row.term) continue;
    const existing = await Keyword.findOne({
      term: new RegExp(`^${row.term.trim()}$`, 'i'),
      targetUrl: row.targetUrl,
    });

    if (existing) {
      Object.assign(existing, row, userId && { updatedBy: userId });
      await existing.save();
      updated += 1;
    } else {
      await Keyword.create({
        ...row,
        source: row.source ?? 'manual',
        ...(userId && { createdBy: userId, updatedBy: userId }),
      });
      created += 1;
    }
  }

  await ActivityLogService.logActivity({
    module: 'keywords',
    action: 'imported',
    entityType: 'keyword',
    summary: `Bulk import: ${created} created, ${updated} updated`,
    actorId: userId,
    actorName: userName,
  });

  return { created, updated };
};

/**
 * Computes high-level overview metrics across all tracked keywords:
 * - Total tracked count
 * - Keywords currently ranking on Page 1 of Google (rank <= 10)
 * - Average SERP position for all ranked keywords
 * - Total count of watchlisted keywords
 *
 * @returns Overview summary statistics object
 */
const getSummary = async () => {
  const keywords = await Keyword.find();
  const total = keywords.length;
  const page1 = keywords.filter((k) => k.currentRank && k.currentRank <= 10).length;
  const ranked = keywords.filter((k) => k.currentRank);
  const avgPosition = ranked.length
    ? Math.round(
        (ranked.reduce((sum, k) => sum + (k.currentRank ?? 0), 0) / ranked.length) * 10
      ) / 10
    : null;
  const watchlistCount = keywords.filter((k) => k.isWatchlisted).length;

  return { total, page1, avgPosition, watchlistCount };
};

/**
 * Analyzes keyword cannibalization risks.
 * Cannibalization occurs when two or more distinct destination URLs target or rank
 * for the exact same search query, splitting domain authority and hurting rankings.
 *
 * @returns List of keyword conflict groups with associated target URLs and ranks
 */
const getCannibalization = async () => {
  const keywords = await Keyword.find({ targetUrl: { $exists: true, $ne: '' } });
  const byTerm = new Map<string, IKeyword[]>();
  keywords.forEach((k) => {
    const normalized = k.term.toLowerCase().trim().replace(/\s+/g, ' ');
    const list = byTerm.get(normalized) ?? [];
    list.push(k);
    byTerm.set(normalized, list);
  });

  const conflicts: Array<{ term: string; targets: Array<{ id: string; targetUrl: string; currentRank?: number }> }> = [];
  for (const [term, group] of byTerm.entries()) {
    const distinctUrls = new Set(group.map((k) => k.targetUrl));
    if (distinctUrls.size > 1) {
      conflicts.push({
        term,
        targets: group.map((k) => ({ id: k._id!.toString(), targetUrl: k.targetUrl!, currentRank: k.currentRank })),
      });
    }
  }
  return conflicts;
};

/**
 * Identifies keyword ranking volatility:
 * - Lost keywords: Previously ranked, but no longer rank in the latest crawl
 * - Newly ranking keywords: Started ranking with no prior ranking recorded
 *
 * @returns Object separating lost and newly ranked keyword documents
 */
const getLostAndNew = async () => {
  const keywords = await Keyword.find();
  const lost = keywords.filter((k) => k.previousRank !== undefined && k.currentRank === undefined);
  const newlyRanking = keywords.filter((k) => k.currentRank !== undefined && k.previousRank === undefined);
  return { lost, new: newlyRanking };
};

export const KeywordService = {
  createKeyword,
  getAllKeywords,
  updateKeyword,
  toggleWatchlist,
  deleteKeyword,
  bulkImport,
  getSummary,
  getCannibalization,
  getLostAndNew,
};

