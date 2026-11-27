import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { AiVisibilityCheck, AiPromptLibraryItem, AiRecommendationLogEntry } from './geoAi.model';
import { IAiVisibilityCheck, IAiPromptLibraryItem, IAiRecommendationLogEntry } from './geoAi.interface';
import { KpiMetric } from '../traffic/traffic.model';
import { ActivityLogService } from '../activityLog/activityLog.service';

/**
 * Records an AI engine visibility check executed by a team member.
 * Ensures the actor's name is captured for audit trails and publishes an
 * activity log entry so team members know when AI mentions were audited.
 */
const createCheck = async (
  payload: Partial<IAiVisibilityCheck>,
  userId?: string,
  userName?: string
): Promise<IAiVisibilityCheck> => {
  if (!userName) {
    throw new AppError(httpStatus.BAD_REQUEST, 'A checked-by name is required for AI visibility checks');
  }
  const check = await AiVisibilityCheck.create({
    ...payload,
    checkedBy: userId,
    checkedByName: userName,
    checkedAt: payload.checkedAt ?? new Date(),
  });
  await ActivityLogService.logActivity({
    module: 'geo-ai',
    action: 'created',
    entityType: 'aiVisibilityCheck',
    entityId: check._id?.toString(),
    summary: `Logged AI visibility check on ${check.engine} for "${check.queryText}"`,
    actorId: userId,
    actorName: userName,
  });
  return check;
};

/**
 * Retrieves past AI visibility checks, optionally filtering by specific LLM/search engine
 * (e.g., ChatGPT, Perplexity, Gemini) sorted in reverse chronological order.
 */
const getAllChecks = async (filters: { engine?: string }): Promise<IAiVisibilityCheck[]> => {
  const query: Record<string, unknown> = {};
  if (filters.engine) query.engine = filters.engine;
  return await AiVisibilityCheck.find(query).sort({ checkedAt: -1 });
};

/**
 * Permanently removes an AI visibility check record by its ID.
 */
const deleteCheck = async (id: string): Promise<void> => {
  const check = await AiVisibilityCheck.findByIdAndDelete(id);
  if (!check) {
    throw new AppError(httpStatus.NOT_FOUND, 'AI visibility check not found');
  }
};

/**
 * Saves a prompt template into the team's shared prompt library for standardized AI audits.
 */
const createPromptLibraryItem = async (
  payload: Partial<IAiPromptLibraryItem>,
  userId?: string
): Promise<IAiPromptLibraryItem> => {
  return await AiPromptLibraryItem.create({ ...payload, createdBy: userId });
};

/**
 * Returns all saved prompt templates sorted newest first for team exploration.
 */
const getPromptLibrary = async (): Promise<IAiPromptLibraryItem[]> => {
  return await AiPromptLibraryItem.find().sort({ createdAt: -1 });
};

/**
 * Removes a prompt template from the library by its ID.
 */
const deletePromptLibraryItem = async (id: string): Promise<void> => {
  const item = await AiPromptLibraryItem.findByIdAndDelete(id);
  if (!item) {
    throw new AppError(httpStatus.NOT_FOUND, 'Prompt not found');
  }
};

/**
 * Logs an actionable optimization recommendation arising from AI search observations.
 */
const createRecommendation = async (
  payload: Partial<IAiRecommendationLogEntry>,
  userId?: string
): Promise<IAiRecommendationLogEntry> => {
  return await AiRecommendationLogEntry.create({ ...payload, createdBy: userId });
};

/**
 * Retrieves all AI optimization recommendations, hydrating related visibility check details.
 */
const getRecommendations = async (): Promise<IAiRecommendationLogEntry[]> => {
  return await AiRecommendationLogEntry.find().sort({ createdAt: -1 }).populate('aiVisibilityCheckId');
};

/**
 * Updates the status or implementation notes of an AI recommendation.
 */
const updateRecommendation = async (
  id: string,
  payload: Partial<IAiRecommendationLogEntry>
): Promise<IAiRecommendationLogEntry> => {
  const entry = await AiRecommendationLogEntry.findByIdAndUpdate(id, payload, { new: true });
  if (!entry) {
    throw new AppError(httpStatus.NOT_FOUND, 'Recommendation not found');
  }
  return entry;
};

/**
 * Compiles a 30-day executive performance summary of AI visibility, calculating:
 * - Brand mention rate (%) across all queries tested.
 * - Total citation counts (linkbacks from AI answers).
 * - Total traffic sessions referred by AI engines.
 * - Per-engine breakdown of mentions vs total queries.
 */
const getSummary = async () => {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const [recentChecks, aiReferralMetrics] = await Promise.all([
    AiVisibilityCheck.find({ checkedAt: { $gte: thirtyDaysAgo } }),
    KpiMetric.find({ metricKey: 'aiReferralSessions', date: { $gte: thirtyDaysAgo } }),
  ]);

  const mentionedCount = recentChecks.filter((c) => c.brandMentioned).length;
  const visibilityScore = recentChecks.length ? Math.round((mentionedCount / recentChecks.length) * 100) : 0;
  const citationCount = recentChecks.filter((c) => c.citedUrl).length;
  const aiReferralSessions30d = aiReferralMetrics.reduce((sum, m) => sum + m.value, 0);

  const byEngine: Record<string, { total: number; mentioned: number }> = {};
  recentChecks.forEach((c) => {
    byEngine[c.engine] = byEngine[c.engine] || { total: 0, mentioned: 0 };
    byEngine[c.engine].total += 1;
    if (c.brandMentioned) byEngine[c.engine].mentioned += 1;
  });

  return { visibilityScore, citationCount, aiReferralSessions30d, checksLast30d: recentChecks.length, byEngine };
};

export const GeoAiService = {
  createCheck,
  getAllChecks,
  deleteCheck,
  createPromptLibraryItem,
  getPromptLibrary,
  deletePromptLibraryItem,
  createRecommendation,
  getRecommendations,
  updateRecommendation,
  getSummary,
};
