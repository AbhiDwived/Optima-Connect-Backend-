import httpStatus from 'http-status';
import { HydratedDocument } from 'mongoose';
import AppError from '../../../errors/AppError';
import { Competitor } from './competitor.model';
import { ICompetitor } from './competitor.interface';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { TrashService } from '../trash/trash.service';

/** Number of days before an unaudited competitor profile is flagged as stale */
const STALE_DAYS = 90;

/**
 * Enriches a competitor document with an `isStale` boolean flag.
 * True if `lastReviewedAt` is missing or was conducted over 90 days ago.
 *
 * @param competitor - Hydrated Mongoose competitor document
 * @returns Plain JavaScript competitor object with `isStale` property
 */
const withStaleFlag = (competitor: HydratedDocument<ICompetitor>) => {
  const doc = competitor.toObject() as ICompetitor;
  const isStale = doc.lastReviewedAt
    ? (Date.now() - new Date(doc.lastReviewedAt).getTime()) / (1000 * 60 * 60 * 24) > STALE_DAYS
    : true;
  return { ...doc, isStale };
};

/**
 * Registers a new competitor profile and logs an activity audit record.
 *
 * @param payload - Competitor details
 * @param userId - ID of the creating user
 * @param userName - Name or email of creating user
 * @returns Created competitor document
 */
const createCompetitor = async (
  payload: Partial<ICompetitor>,
  userId?: string,
  userName?: string
): Promise<ICompetitor> => {
  const competitor = await Competitor.create({ ...payload, createdBy: userId });
  await ActivityLogService.logActivity({
    module: 'competitors',
    action: 'created',
    entityType: 'competitor',
    entityId: competitor._id?.toString(),
    summary: `Added competitor "${competitor.domain}"`,
    actorId: userId,
    actorName: userName,
  });
  return competitor;
};

/**
 * Retrieves all tracked competitors ordered newest first.
 * Augments each record with an `isStale` evaluation.
 *
 * @returns Array of enriched competitor objects
 */
const getAllCompetitors = async () => {
  const competitors = await Competitor.find().sort({ createdAt: -1 });
  return competitors.map(withStaleFlag);
};

/**
 * Updates a competitor profile.
 * If estimated monthly traffic has changed, automatically preserves the new data point
 * into `trafficHistory` to plot long-term competitive growth curves.
 *
 * @param id - Competitor MongoDB document ID
 * @param payload - Updated competitor attributes
 * @param userId - ID of modifying user
 * @param userName - Name of modifying user
 * @returns Updated competitor object with freshness flag
 */
const updateCompetitor = async (
  id: string,
  payload: Partial<ICompetitor>,
  userId?: string,
  userName?: string
): Promise<ICompetitor> => {
  const competitor = await Competitor.findById(id);
  if (!competitor) {
    throw new AppError(httpStatus.NOT_FOUND, 'Competitor not found');
  }

  // Automatically record traffic history when estimated traffic updates
  if (payload.estMonthlyTraffic !== undefined && payload.estMonthlyTraffic !== competitor.estMonthlyTraffic) {
    competitor.trafficHistory = [
      ...(competitor.trafficHistory ?? []),
      { date: new Date(), estMonthlyTraffic: payload.estMonthlyTraffic },
    ];
  }

  Object.assign(competitor, payload);
  await competitor.save();
  await ActivityLogService.logActivity({
    module: 'competitors',
    action: 'updated',
    entityType: 'competitor',
    entityId: competitor._id?.toString(),
    summary: `Updated competitor "${competitor.domain}"`,
    actorId: userId,
    actorName: userName,
  });
  return withStaleFlag(competitor) as ICompetitor;
};

/**
 * Appends a URL spot-check to a competitor profile.
 * Records catalog shifts, page drops, or re-indexing events.
 *
 * @param id - Competitor MongoDB document ID
 * @param spotCheck - URL, status type ('new' | 'reindexed' | 'removed'), and notes
 * @returns Updated competitor document
 */
const addPageSpotCheck = async (
  id: string,
  spotCheck: { url: string; type: 'new' | 'reindexed' | 'removed'; note?: string }
): Promise<ICompetitor> => {
  const competitor = await Competitor.findById(id);
  if (!competitor) {
    throw new AppError(httpStatus.NOT_FOUND, 'Competitor not found');
  }
  competitor.pageSpotChecks = [
    ...(competitor.pageSpotChecks ?? []),
    { ...spotCheck, checkedAt: new Date() },
  ];
  await competitor.save();
  return withStaleFlag(competitor) as ICompetitor;
};

/**
 * Moves a competitor record to Trash before permanently removing it from the database.
 * Protects intelligence gathering notes and historical traffic logs.
 *
 * @param id - Competitor MongoDB document ID
 * @param userId - ID of deleting user
 * @param userName - Name of deleting user
 */
const deleteCompetitor = async (id: string, userId?: string, userName?: string): Promise<void> => {
  const competitor = await Competitor.findById(id);
  if (!competitor) {
    throw new AppError(httpStatus.NOT_FOUND, 'Competitor not found');
  }
  await TrashService.moveToTrash(
    'competitor',
    competitor.domain,
    competitor.toObject() as unknown as Record<string, unknown>,
    userId,
    userName
  );
  await Competitor.findByIdAndDelete(id);
  await ActivityLogService.logActivity({
    module: 'competitors',
    action: 'deleted',
    entityType: 'competitor',
    entityId: id,
    summary: `Moved competitor "${competitor.domain}" to Trash`,
    actorId: userId,
    actorName: userName,
  });
};

/**
 * Computes high-level overview metrics across all tracked competitors:
 * - total: Number of tracked competitor domains
 * - staleCount: Competitors not reviewed in over 90 days
 * - keywordGapCount: Total number of identified keyword gap opportunities
 *
 * @returns Competitive intelligence summary statistics
 */
const getSummary = async () => {
  const competitors = await Competitor.find();
  const staleCount = competitors.filter(
    (c) => !c.lastReviewedAt || (Date.now() - new Date(c.lastReviewedAt).getTime()) / (1000 * 60 * 60 * 24) > STALE_DAYS
  ).length;
  const keywordGapCount = competitors.reduce((sum, c) => sum + (c.keywordGaps?.length ?? 0), 0);

  return {
    total: competitors.length,
    staleCount,
    keywordGapCount,
  };
};

export const CompetitorService = {
  createCompetitor,
  getAllCompetitors,
  updateCompetitor,
  addPageSpotCheck,
  deleteCompetitor,
  getSummary,
};

