import crypto from 'crypto';
import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { ReportTemplate, ReportSnapshot } from './report.model';
import { IMarketingReportTemplate, IMarketingReportSnapshot, TReportModule } from './report.interface';
import { SeoTask } from '../seoTask/seoTask.model';
import { Keyword } from '../keyword/keyword.model';
import { KpiMetric } from '../traffic/traffic.model';
import { Backlink } from '../backlink/backlink.model';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { TrashService } from '../trash/trash.service';

const ALL_MODULES: TReportModule[] = ['tasks', 'keywords', 'traffic', 'backlinks'];

/**
 * Saves a new reusable report template record.
 */
const createTemplate = async (
  payload: { name: string; moduleSelection: TReportModule[] },
  userId?: string
): Promise<IMarketingReportTemplate> => {
  return await ReportTemplate.create({ ...payload, ...(userId && { createdBy: userId }) });
};

/**
 * Retrieves all report templates in descending order of creation.
 */
const getTemplates = async (): Promise<IMarketingReportTemplate[]> => {
  return await ReportTemplate.find().sort({ createdAt: -1 });
};

/**
 * Moves a report template to the Trash collection to prevent accidental deletion
 * and removes it from active templates.
 */
const deleteTemplate = async (id: string, userId?: string, userName?: string): Promise<void> => {
  const template = await ReportTemplate.findById(id);
  if (!template) {
    throw new AppError(httpStatus.NOT_FOUND, 'Report template not found');
  }
  await TrashService.moveToTrash(
    'reportTemplate',
    template.name,
    template.toObject() as unknown as Record<string, unknown>,
    userId,
    userName
  );
  await ReportTemplate.findByIdAndDelete(id);
};

/**
 * Computes live SEO task execution metrics for report snapshots:
 * total count, statuses (Done, Blocked, InProgress, NotStarted), and completion %.
 */
const buildTasksSection = async () => {
  const tasks = await SeoTask.find();
  const total = tasks.length;
  const done = tasks.filter((t) => t.status === 'Done').length;
  const blocked = tasks.filter((t) => t.status === 'Blocked').length;
  const inProgress = tasks.filter((t) => t.status === 'InProgress').length;
  const notStarted = tasks.filter((t) => t.status === 'NotStarted').length;
  return {
    total,
    done,
    inProgress,
    blocked,
    notStarted,
    completedPercent: total ? Math.round((done / total) * 100) : 0,
  };
};

/**
 * Computes organic search keyword performance metrics for report snapshots:
 * total tracked, Page 1 rankings (rank <= 10), average SERP rank, and watchlist count.
 */
const buildKeywordsSection = async () => {
  const keywords = await Keyword.find();
  const ranked = keywords.filter((k) => k.currentRank);
  return {
    total: keywords.length,
    page1Count: keywords.filter((k) => k.currentRank && k.currentRank <= 10).length,
    avgPosition: ranked.length
      ? Math.round((ranked.reduce((sum, k) => sum + (k.currentRank ?? 0), 0) / ranked.length) * 10) / 10
      : null,
    watchlistCount: keywords.filter((k) => k.isWatchlisted).length,
  };
};

/**
 * Aggregates web traffic and search analytics within the requested date range:
 * sessions, organic clicks, search impressions, zero-click opportunity gap, and transactions.
 */
const buildTrafficSection = async (periodStart: Date, periodEnd: Date) => {
  const metrics = await KpiMetric.find({ date: { $gte: periodStart, $lte: periodEnd } });
  const sum = (key: string) => metrics.filter((m) => m.metricKey === key).reduce((s, m) => s + m.value, 0);
  const sessions = sum('sessions');
  const clicks = sum('clicks');
  const impressions = sum('impressions');
  return {
    sessions,
    clicks,
    impressions,
    zeroClickGap: impressions > clicks ? impressions - clicks : 0,
    purchases: sum('purchases'),
  };
};

/**
 * Aggregates link graph health metrics:
 * unique referring domains, toxic link count, lost links, and disavowed backlinks.
 */
const buildBacklinksSection = async () => {
  const backlinks = await Backlink.find();
  return {
    referringDomains: new Set(backlinks.map((b) => b.referringDomain)).size,
    toxicCount: backlinks.filter((b) => b.status === 'toxic').length,
    lostCount: backlinks.filter((b) => b.status === 'lost').length,
    disavowedCount: backlinks.filter((b) => b.status === 'disavowed').length,
  };
};

/**
 * Compiles and freezes a point-in-time marketing report snapshot.
 * Resolves optional template modules, fetches selected subsystem data in parallel,
 * persists the snapshot document, and registers an activity log entry.
 */
const generateReport = async (payload: {
  name?: string;
  periodStart: string;
  periodEnd: string;
  templateId?: string;
  moduleSelection?: TReportModule[];
  userId?: string;
  userName?: string;
}): Promise<IMarketingReportSnapshot> => {
  const periodStart = new Date(payload.periodStart);
  const periodEnd = new Date(payload.periodEnd);

  let moduleSelection = payload.moduleSelection ?? ALL_MODULES;
  let templateName: string | undefined;

  if (payload.templateId) {
    const template = await ReportTemplate.findById(payload.templateId);
    if (!template) {
      throw new AppError(httpStatus.NOT_FOUND, 'Report template not found');
    }
    moduleSelection = template.moduleSelection;
    templateName = template.name;
  }

  const sections: Record<string, unknown> = {};
  if (moduleSelection.includes('tasks')) sections.tasks = await buildTasksSection();
  if (moduleSelection.includes('keywords')) sections.keywords = await buildKeywordsSection();
  if (moduleSelection.includes('traffic')) sections.traffic = await buildTrafficSection(periodStart, periodEnd);
  if (moduleSelection.includes('backlinks')) sections.backlinks = await buildBacklinksSection();

  const snapshot = await ReportSnapshot.create({
    name: payload.name || `Report ${periodStart.toLocaleDateString()} - ${periodEnd.toLocaleDateString()}`,
    periodStart,
    periodEnd,
    templateId: payload.templateId,
    templateName,
    moduleSelection,
    sections,
    generatedBy: payload.userId,
    generatedByName: payload.userName,
  });

  await ActivityLogService.logActivity({
    module: 'reports',
    action: 'generated',
    entityType: 'reportSnapshot',
    entityId: snapshot._id?.toString(),
    summary: `Generated report "${snapshot.name}"`,
    actorId: payload.userId,
    actorName: payload.userName,
  });

  return snapshot;
};

/**
 * Retrieves all frozen report snapshots sorted by generation date.
 */
const getSnapshots = async (): Promise<IMarketingReportSnapshot[]> => {
  return await ReportSnapshot.find().sort({ generatedAt: -1 });
};

/**
 * Retrieves a single report snapshot by its ID.
 */
const getSnapshot = async (id: string): Promise<IMarketingReportSnapshot> => {
  const snapshot = await ReportSnapshot.findById(id);
  if (!snapshot) {
    throw new AppError(httpStatus.NOT_FOUND, 'Report snapshot not found');
  }
  return snapshot;
};

/**
 * Permanently deletes a report snapshot from storage.
 */
const deleteSnapshot = async (id: string): Promise<void> => {
  const snapshot = await ReportSnapshot.findByIdAndDelete(id);
  if (!snapshot) {
    throw new AppError(httpStatus.NOT_FOUND, 'Report snapshot not found');
  }
};

/**
 * Generates an unguessable 48-character hex cryptographic token
 * allowing clients to view this snapshot via public read-only link.
 */
const createShareLink = async (id: string): Promise<IMarketingReportSnapshot> => {
  const snapshot = await ReportSnapshot.findById(id);
  if (!snapshot) {
    throw new AppError(httpStatus.NOT_FOUND, 'Report snapshot not found');
  }
  snapshot.shareToken = crypto.randomBytes(24).toString('hex');
  snapshot.shareTokenCreatedAt = new Date();
  await snapshot.save();
  return snapshot;
};

/**
 * Deactivates an active share token, immediately cutting off public access to the report.
 */
const revokeShareLink = async (id: string): Promise<void> => {
  const snapshot = await ReportSnapshot.findById(id);
  if (!snapshot) {
    throw new AppError(httpStatus.NOT_FOUND, 'Report snapshot not found');
  }
  snapshot.shareToken = null;
  snapshot.shareTokenCreatedAt = null;
  await snapshot.save();
};

/**
 * Resolves a report snapshot using its unguessable public share token.
 */
const getSharedSnapshot = async (token: string): Promise<IMarketingReportSnapshot> => {
  const snapshot = await ReportSnapshot.findOne({ shareToken: token });
  if (!snapshot) {
    throw new AppError(httpStatus.NOT_FOUND, 'This share link is invalid or has been revoked');
  }
  return snapshot;
};

export const ReportService = {
  createTemplate,
  getTemplates,
  deleteTemplate,
  generateReport,
  getSnapshots,
  getSnapshot,
  deleteSnapshot,
  createShareLink,
  revokeShareLink,
  getSharedSnapshot,
};
