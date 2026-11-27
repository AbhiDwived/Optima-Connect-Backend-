import { Types } from 'mongoose';
import httpStatus from 'http-status';
import { Model } from 'mongoose';
import AppError from '../../../errors/AppError';
import { uploadBufferToS3 } from '../../../utils/s3Upload';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { BackupRecord } from './backup.model';
import { IBackupRecord } from './backup.interface';

import { ContentItem, ContentRevision } from '../contentItem/contentItem.model';
import { ActivityLogEntry } from '../activityLog/activityLog.model';
import { MarketplaceSurface } from '../marketplaceSeo/marketplaceSeo.model';
import { Backlink } from '../backlink/backlink.model';
import { EventLog } from '../eventLog/eventLog.model';
import { LocalListing } from '../localSeo/localSeo.model';
import { Lead, LeadActivity } from '../lead/lead.model';
import { Competitor } from '../competitor/competitor.model';
import { AiRecommendation } from '../aiAssistant/aiAssistant.model';
import { Campaign } from '../campaign/campaign.model';
import { MarketingNotification, NotificationPreference } from '../notification/notification.model';
import { VendorScoreWeights } from '../vendorAnalytics/vendorAnalytics.model';
import { SeoPhase } from '../seoPhase/seoPhase.model';
import {
  TechnicalSnapshot,
  OnPageIssue,
  RedirectRule,
  SchemaCoverageItem,
  StructuredDataTest,
} from '../technicalSeo/technicalSeo.model';
import { IntegrationConnection } from '../integration/integration.model';
import { SeoTaskSubtask } from '../seoTask/seoTaskSubtask.model';
import { ReportTemplate, ReportSnapshot } from '../report/report.model';
import { Keyword } from '../keyword/keyword.model';
import { AutomationRule } from '../automation/automation.model';
import { CustomerSegmentTag } from '../segmentation/segmentation.model';
import { SeoTask } from '../seoTask/seoTask.model';
import { SeoTaskChangeLog } from '../seoTask/seoTaskChangeLog.model';
import { KpiMetric, LandingPageMetric, PageSpeedSnapshot, ClarityLink } from '../traffic/traffic.model';
import { SeoTaskComment } from '../seoTask/seoTaskComment.model';
import { AiVisibilityCheck, AiPromptLibraryItem, AiRecommendationLogEntry } from '../geoAi/geoAi.model';

/**
 * Maximum number of telemetry events included in a backup archive.
 * Prevents memory overflows and bloated archive files caused by continuous telemetry ingestion.
 */
const EVENT_LOG_BACKUP_LIMIT = 5000;

/**
 * Registry of all marketing sub-module models to be serialized during a system backup.
 * Each entry associates an export label with its corresponding Mongoose Model and optional limit.
 */
const BACKUP_MODELS: Array<{ label: string; model: Model<unknown>; limit?: number }> = [
  { label: 'keywords', model: Keyword as unknown as Model<unknown> },
  { label: 'backlinks', model: Backlink as unknown as Model<unknown> },
  { label: 'seoTasks', model: SeoTask as unknown as Model<unknown> },
  { label: 'seoTaskSubtasks', model: SeoTaskSubtask as unknown as Model<unknown> },
  { label: 'seoTaskComments', model: SeoTaskComment as unknown as Model<unknown> },
  { label: 'seoTaskChangeLogs', model: SeoTaskChangeLog as unknown as Model<unknown> },
  { label: 'seoPhases', model: SeoPhase as unknown as Model<unknown> },
  { label: 'kpiMetrics', model: KpiMetric as unknown as Model<unknown> },
  { label: 'landingPageMetrics', model: LandingPageMetric as unknown as Model<unknown> },
  { label: 'pageSpeedSnapshots', model: PageSpeedSnapshot as unknown as Model<unknown> },
  { label: 'clarityLinks', model: ClarityLink as unknown as Model<unknown> },
  { label: 'technicalSnapshots', model: TechnicalSnapshot as unknown as Model<unknown> },
  { label: 'onPageIssues', model: OnPageIssue as unknown as Model<unknown> },
  { label: 'redirectRules', model: RedirectRule as unknown as Model<unknown> },
  { label: 'schemaCoverageItems', model: SchemaCoverageItem as unknown as Model<unknown> },
  { label: 'structuredDataTests', model: StructuredDataTest as unknown as Model<unknown> },
  { label: 'localListings', model: LocalListing as unknown as Model<unknown> },
  { label: 'marketplaceSurfaces', model: MarketplaceSurface as unknown as Model<unknown> },
  { label: 'aiVisibilityChecks', model: AiVisibilityCheck as unknown as Model<unknown> },
  { label: 'aiPromptLibraryItems', model: AiPromptLibraryItem as unknown as Model<unknown> },
  { label: 'aiRecommendationLogEntries', model: AiRecommendationLogEntry as unknown as Model<unknown> },
  { label: 'competitors', model: Competitor as unknown as Model<unknown> },
  { label: 'contentItems', model: ContentItem as unknown as Model<unknown> },
  { label: 'contentRevisions', model: ContentRevision as unknown as Model<unknown> },
  { label: 'campaigns', model: Campaign as unknown as Model<unknown> },
  { label: 'leads', model: Lead as unknown as Model<unknown> },
  { label: 'leadActivities', model: LeadActivity as unknown as Model<unknown> },
  { label: 'reportTemplates', model: ReportTemplate as unknown as Model<unknown> },
  { label: 'reportSnapshots', model: ReportSnapshot as unknown as Model<unknown> },
  { label: 'notifications', model: MarketingNotification as unknown as Model<unknown> },
  { label: 'notificationPreferences', model: NotificationPreference as unknown as Model<unknown> },
  { label: 'automationRules', model: AutomationRule as unknown as Model<unknown> },
  { label: 'aiRecommendations', model: AiRecommendation as unknown as Model<unknown> },
  { label: 'customerSegmentTags', model: CustomerSegmentTag as unknown as Model<unknown> },
  { label: 'vendorScoreWeights', model: VendorScoreWeights as unknown as Model<unknown> },
  { label: 'integrationConnections', model: IntegrationConnection as unknown as Model<unknown> },
  { label: 'activityLogEntries', model: ActivityLogEntry as unknown as Model<unknown> },
  { label: 'eventLogs', model: EventLog as unknown as Model<unknown>, limit: EVENT_LOG_BACKUP_LIMIT },
];

/**
 * Creates a comprehensive snapshot of all marketing collections and uploads it to AWS S3.
 * 
 * Process:
 * 1. Iterates over all models in BACKUP_MODELS using lean queries for memory efficiency.
 * 2. Compiles documents into a unified JSON object with execution timestamp and counts.
 * 3. Uploads the buffer directly to S3 under the 'marketing-backups' folder.
 * 4. Saves a completed BackupRecord document with download link and byte size.
 * 5. Logs the backup creation in ActivityLogService for audit trail.
 * 6. If any step fails, creates a failed BackupRecord with error details for transparency.
 * 
 * @param userId ID of the admin triggering the backup
 * @param userName Display name or email of the admin
 * @returns The created BackupRecord (completed or failed)
 */
const createBackup = async (userId?: string, userName?: string): Promise<IBackupRecord> => {
  const bundle: Record<string, unknown[]> = {};
  const collectionCounts: Record<string, number> = {};

  try {
    for (const { label, model, limit } of BACKUP_MODELS) {
      const query = model.find({}).lean();
      const docs = limit ? await query.sort({ createdAt: -1 }).limit(limit) : await query;
      bundle[label] = docs;
      collectionCounts[label] = docs.length;
    }

    const payload = {
      generatedAt: new Date().toISOString(),
      note: `eventLogs capped to the most recent ${EVENT_LOG_BACKUP_LIMIT} records due to high write volume`,
      collections: bundle,
    };

    const buffer = Buffer.from(JSON.stringify(payload));
    const fileUrl = await uploadBufferToS3(buffer, 'marketing-backup.json', 'application/json', 'marketing-backups');

    const record = await BackupRecord.create({
      status: 'completed',
      fileUrl,
      sizeBytes: buffer.byteLength,
      collectionCounts,
      createdBy: userId ? new Types.ObjectId(userId) : undefined,
      createdByName: userName,
    });

    await ActivityLogService.logActivity({
      module: 'settings',
      action: 'created',
      entityType: 'backup',
      entityId: record._id?.toString(),
      summary: `Created manual backup (${(buffer.byteLength / 1024).toFixed(1)} KB, ${BACKUP_MODELS.length} collections)`,
      actorId: userId,
      actorName: userName,
    });

    return record;
  } catch (err) {
    const record = await BackupRecord.create({
      status: 'failed',
      errorMessage: (err as Error).message,
      createdBy: userId ? new Types.ObjectId(userId) : undefined,
      createdByName: userName,
    });
    return record;
  }
};

/**
 * Retrieves the historical log of past marketing backups.
 * Capped at 50 most recent entries.
 * 
 * @returns Array of backup records ordered newest first
 */
const getHistory = async (): Promise<IBackupRecord[]> => {
  return BackupRecord.find({}).sort({ createdAt: -1 }).limit(50);
};

/**
 * Retrieves a single backup record by its database ID.
 * 
 * @param id The ObjectId string of the backup record
 * @returns The matching backup document
 * @throws AppError 404 if record is not found
 */
const getById = async (id: string): Promise<IBackupRecord> => {
  const record = await BackupRecord.findById(id);
  if (!record) throw new AppError(httpStatus.NOT_FOUND, 'Backup record not found');
  return record;
};

export const BackupService = {
  createBackup,
  getHistory,
  getById,
};

