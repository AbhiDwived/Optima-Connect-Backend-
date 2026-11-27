import { MarketingNotification, NotificationPreference } from './notification.model';
import { IMarketingNotification, TNotificationType } from './notification.interface';
import { SeoTask } from '../seoTask/seoTask.model';
import { Keyword } from '../keyword/keyword.model';
import { TechnicalSnapshot } from '../technicalSeo/technicalSeo.model';
import { ContentItem } from '../contentItem/contentItem.model';
import { Lead, LeadActivity } from '../lead/lead.model';

/**
 * Checks whether alerts for a particular notification type are enabled in preferences.
 * Defaults to true if no preference record exists.
 * 
 * @param type Notification category
 * @returns Boolean flag indicating if alerts should be generated
 */
const isTypeEnabled = async (type: TNotificationType): Promise<boolean> => {
  const pref = await NotificationPreference.findOne({ type });
  return pref ? pref.isEnabled : true;
};

/**
 * Creates an in-app notification if:
 * 1. Alerts of this category are enabled in preferences.
 * 2. An unread notification for the same type and entity does not already exist (deduplication).
 * 
 * @param payload Notification data
 */
const createIfNew = async (payload: {
  type: TNotificationType;
  severity: IMarketingNotification['severity'];
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
}): Promise<void> => {
  if (!(await isTypeEnabled(payload.type))) return;

  const existing = await MarketingNotification.findOne({
    type: payload.type,
    entityId: payload.entityId,
    isRead: false,
  });
  if (existing) return;

  await MarketingNotification.create(payload);
};

/**
 * Scans for tasks that are marked as 'Blocked' or have passed their due date without completion.
 */
const scanOverdueAndBlockedTasks = async (): Promise<void> => {
  const now = new Date();
  const tasks = await SeoTask.find({
    $or: [{ status: 'Blocked' }, { dueDate: { $lt: now }, status: { $ne: 'Done' } }],
  });

  for (const task of tasks) {
    const label = `Phase ${task.phaseNumber} · Task ${task.taskNumber} — ${task.title}`;
    if (task.status === 'Blocked') {
      await createIfNew({
        type: 'taskBlocked',
        severity: 'high',
        title: 'Task blocked',
        message: `${label} is Blocked${task.notes ? `: ${task.notes}` : ''}`,
        entityType: 'seoTask',
        entityId: task._id?.toString(),
      });
    } else if (task.dueDate && task.dueDate < now) {
      await createIfNew({
        type: 'taskOverdue',
        severity: 'medium',
        title: 'Task overdue',
        message: `${label} was due ${new Date(task.dueDate).toLocaleDateString()}`,
        entityType: 'seoTask',
        entityId: task._id?.toString(),
      });
    }
  }
};

/**
 * Scans for search keywords whose position dropped by threshold positions or more.
 * 
 * @param threshold Number of positions dropped to trigger an alert (default 5)
 */
const scanRankDrops = async (threshold = 5): Promise<void> => {
  const keywords = await Keyword.find({
    currentRank: { $exists: true },
    previousRank: { $exists: true },
  });

  for (const k of keywords) {
    if (k.currentRank! - k.previousRank! >= threshold) {
      await createIfNew({
        type: 'rankDrop',
        severity: 'medium',
        title: 'Ranking drop',
        message: `"${k.term}" dropped from position ${k.previousRank} to ${k.currentRank}`,
        entityType: 'keyword',
        entityId: k._id?.toString(),
      });
    }
  }
};

/**
 * Scans for expiring SSL certificates.
 * Escalates severity to 'critical' if expiration is within 7 days.
 * 
 * @param daysThreshold Warning horizon in days (default 30)
 */
const scanSslExpiry = async (daysThreshold = 30): Promise<void> => {
  const latest = await TechnicalSnapshot.findOne().sort({ checkedAt: -1 });
  if (!latest?.sslExpiryDate) return;

  const daysUntilExpiry = Math.ceil(
    (new Date(latest.sslExpiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  );
  if (daysUntilExpiry <= daysThreshold) {
    await createIfNew({
      type: 'sslExpiring',
      severity: daysUntilExpiry <= 7 ? 'critical' : 'high',
      title: 'SSL certificate expiring',
      message: `SSL certificate expires in ${daysUntilExpiry} day(s) (${new Date(latest.sslExpiryDate).toLocaleDateString()})`,
      entityType: 'technicalSnapshot',
      entityId: latest._id?.toString(),
    });
  }
};

/**
 * Scans for editorial content items whose scheduled review due date has passed.
 */
const scanContentReviewDue = async (): Promise<void> => {
  const now = new Date();
  const items = await ContentItem.find({ reviewDueDate: { $lt: now } });

  for (const item of items) {
    await createIfNew({
      type: 'contentReviewDue',
      severity: 'low',
      title: 'Content review due',
      message: `"${item.title}" was due for review on ${new Date(item.reviewDueDate!).toLocaleDateString()}`,
      entityType: 'contentItem',
      entityId: item._id?.toString(),
    });
  }
};

/**
 * Scans for CRM lead sales follow-up reminders that have matured.
 */
const scanLeadReminders = async (): Promise<void> => {
  const now = new Date();
  const dueReminders = await LeadActivity.find({ type: 'reminderSet', remindAt: { $lte: now } });

  for (const reminder of dueReminders) {
    const lead = await Lead.findById(reminder.leadId);
    if (!lead) continue;
    await createIfNew({
      type: 'leadFollowUp',
      severity: 'medium',
      title: 'Lead follow-up due',
      message: `Follow up on "${lead.name}" (${lead.pipelineStage})${reminder.body ? `: ${reminder.body}` : ''}`,
      entityType: 'leadActivity',
      entityId: reminder._id?.toString(),
    });
  }
};

/**
 * Runs all operational health and merchandising scanners concurrently.
 */
const runScan = async (): Promise<void> => {
  await Promise.all([
    scanOverdueAndBlockedTasks(),
    scanRankDrops(),
    scanSslExpiry(),
    scanContentReviewDue(),
    scanLeadReminders(),
  ]);
};

/**
 * Directly emits an in-app notification when an automated rule triggers.
 * 
 * @param ruleName Name of triggering automation rule
 * @param message Diagnostic description of the event
 * @param entityId Optional related document ID
 */
const notifyAutomation = async (ruleName: string, message: string, entityId?: string): Promise<void> => {
  await createIfNew({
    type: 'automationTriggered',
    severity: 'medium',
    title: `Automation: ${ruleName}`,
    message,
    entityType: 'automationRule',
    entityId,
  });
};

/**
 * Retrieves notifications ordered newest first, limited to the 200 most recent records.
 * 
 * @param filters Query filter for read/unread state
 * @returns Array of notifications
 */
const getNotifications = async (filters: { isRead?: string }): Promise<IMarketingNotification[]> => {
  const query: Record<string, unknown> = {};
  if (filters.isRead !== undefined) query.isRead = filters.isRead === 'true';
  return await MarketingNotification.find(query).sort({ createdAt: -1 }).limit(200);
};

/**
 * Counts all unread notifications.
 * 
 * @returns Integer count
 */
const getUnreadCount = async (): Promise<number> => {
  return await MarketingNotification.countDocuments({ isRead: false });
};

/**
 * Marks a single notification as read by its ID.
 * 
 * @param id Notification database ID
 */
const markRead = async (id: string): Promise<void> => {
  await MarketingNotification.findByIdAndUpdate(id, { isRead: true });
};

/**
 * Marks all existing unread notifications as read.
 */
const markAllRead = async (): Promise<void> => {
  await MarketingNotification.updateMany({ isRead: false }, { isRead: true });
};

/**
 * Retrieves all configured notification preferences.
 * 
 * @returns Array of preference documents
 */
const getPreferences = async () => {
  return await NotificationPreference.find();
};

/**
 * Updates or creates a user notification preference toggle.
 * 
 * @param type Target notification type
 * @param isEnabled Boolean toggle
 * @returns The updated preference document
 */
const updatePreference = async (type: TNotificationType, isEnabled: boolean) => {
  return await NotificationPreference.findOneAndUpdate(
    { type },
    { isEnabled },
    { new: true, upsert: true }
  );
};

export const NotificationService = {
  runScan,
  notifyAutomation,
  getNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  getPreferences,
  updatePreference,
};

