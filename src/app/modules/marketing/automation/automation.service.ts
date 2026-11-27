import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { AutomationRule } from './automation.model';
import { IMarketingAutomationRule } from './automation.interface';
import { SeoTask } from '../seoTask/seoTask.model';
import { KpiMetric } from '../traffic/traffic.model';
import { Keyword } from '../keyword/keyword.model';
import { TechnicalSnapshot } from '../technicalSeo/technicalSeo.model';
import { NotificationService } from '../notification/notification.service';
import { ActivityLogService } from '../activityLog/activityLog.service';

/**
 * Phase identifier in the SEO task workflow reserved for auto-generated remediation tasks.
 */
const AUTOMATION_PHASE = 9;

/**
 * Creates a new marketing automation rule.
 * 
 * @param payload Rule parameters
 * @param userId Admin user ID
 * @returns The newly created rule document
 */
const createRule = async (
  payload: Partial<IMarketingAutomationRule>,
  userId?: string
): Promise<IMarketingAutomationRule> => {
  return await AutomationRule.create({ ...payload, createdBy: userId });
};

/**
 * Retrieves all automation rules ordered newest first.
 * 
 * @returns Array of automation rules
 */
const getAllRules = async (): Promise<IMarketingAutomationRule[]> => {
  return await AutomationRule.find().sort({ createdAt: -1 });
};

/**
 * Modifies an existing automation rule.
 * 
 * @param id Rule database ID
 * @param payload Updated fields
 * @returns The updated rule document
 * @throws AppError 404 if not found
 */
const updateRule = async (id: string, payload: Partial<IMarketingAutomationRule>): Promise<IMarketingAutomationRule> => {
  const rule = await AutomationRule.findByIdAndUpdate(id, payload, { new: true });
  if (!rule) {
    throw new AppError(httpStatus.NOT_FOUND, 'Automation rule not found');
  }
  return rule;
};

/**
 * Deletes an automation rule by its database ID.
 * 
 * @param id Rule database ID
 * @throws AppError 404 if not found
 */
const deleteRule = async (id: string): Promise<void> => {
  const rule = await AutomationRule.findByIdAndDelete(id);
  if (!rule) {
    throw new AppError(httpStatus.NOT_FOUND, 'Automation rule not found');
  }
};

/**
 * Automatically creates an SEO remediation task when an automation rule triggers.
 * Calculates next task number (starting at 1000) under Phase 9 to isolate automated tasks.
 * 
 * @param ruleName Name of the triggering rule
 * @param message Diagnostic description of the anomaly
 * @param priority Task priority level
 */
const createAutomationTask = async (ruleName: string, message: string, priority: string): Promise<void> => {
  const lastAutomationTask = await SeoTask.findOne({ phaseNumber: AUTOMATION_PHASE, taskNumber: { $gte: 1000 } }).sort({
    taskNumber: -1,
  });
  const nextTaskNumber = (lastAutomationTask?.taskNumber ?? 999) + 1;

  const task = await SeoTask.create({
    phaseNumber: AUTOMATION_PHASE,
    taskNumber: nextTaskNumber,
    title: `[Automation] ${ruleName}`,
    requirementToExecute: message,
    toolNeeded: 'Automation Rule',
    ownerRole: 'Marketing',
    status: 'NotStarted',
    priority,
    deliverable: 'Investigate and resolve the triggering condition',
    labels: ['Automation'],
    notes: message,
    completionPercentage: 0,
    dependsOnTaskIds: [],
    blockedByTaskIds: [],
    relatedTaskIds: [],
  });

  await ActivityLogService.logActivity({
    module: 'seo-tasks',
    action: 'automationCreated',
    entityType: 'seoTask',
    entityId: task._id?.toString(),
    summary: `Rule "${ruleName}" auto-created task: ${message}`,
  });
};

/**
 * Evaluates week-over-week organic traffic drops.
 * Compares sessions from the last 7 days against the preceding 7 days (days 8-14).
 * 
 * @param rule The traffic drop automation rule
 * @returns Diagnostic trigger message if drop exceeds threshold; otherwise null
 */
const evaluateTrafficDrop = async (rule: IMarketingAutomationRule): Promise<string | null> => {
  const threshold = rule.thresholdPercent ?? 15;
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const [recent, previous] = await Promise.all([
    KpiMetric.find({ metricKey: 'sessions', date: { $gte: sevenDaysAgo, $lte: now } }),
    KpiMetric.find({ metricKey: 'sessions', date: { $gte: fourteenDaysAgo, $lt: sevenDaysAgo } }),
  ]);
  const recentSum = recent.reduce((sum, m) => sum + m.value, 0);
  const previousSum = previous.reduce((sum, m) => sum + m.value, 0);
  if (previousSum === 0) return null;

  const dropPercent = Math.round(((previousSum - recentSum) / previousSum) * 100);
  if (dropPercent >= threshold) {
    return `Organic sessions dropped ${dropPercent}% week-over-week (${previousSum} -> ${recentSum})`;
  }
  return null;
};

/**
 * Evaluates search keyword ranking drops against threshold positions.
 * 
 * @param rule The rank drop automation rule
 * @returns Trigger message if any tracked keyword dropped >= threshold positions
 */
const evaluateRankDrop = async (rule: IMarketingAutomationRule): Promise<string | null> => {
  const threshold = rule.thresholdPositions ?? 5;
  const keywords = await Keyword.find({ currentRank: { $exists: true }, previousRank: { $exists: true } });
  const dropped = keywords.filter((k) => k.currentRank! - k.previousRank! >= threshold);
  if (dropped.length > 0) {
    return `${dropped.length} keyword(s) dropped ${threshold}+ positions, incl. "${dropped[0].term}"`;
  }
  return null;
};

/**
 * Evaluates whether open SEO tasks have surpassed their due dates.
 * 
 * @param rule The overdue task automation rule
 * @returns Trigger message if non-completed tasks exceed due dates by thresholdDays
 */
const evaluateTaskOverdue = async (rule: IMarketingAutomationRule): Promise<string | null> => {
  const thresholdDays = rule.thresholdDays ?? 0;
  const cutoff = new Date(Date.now() - thresholdDays * 24 * 60 * 60 * 1000);
  const overdue = await SeoTask.find({ dueDate: { $lt: cutoff }, status: { $ne: 'Done' } });
  if (overdue.length > 0) {
    return `${overdue.length} task(s) overdue by ${thresholdDays}+ day(s), incl. "${overdue[0].title}"`;
  }
  return null;
};

/**
 * Evaluates whether platform SSL certificate is approaching its expiration date.
 * 
 * @param rule The SSL expiry automation rule
 * @returns Trigger message if days remaining until expiry <= thresholdDays
 */
const evaluateSslExpiring = async (rule: IMarketingAutomationRule): Promise<string | null> => {
  const thresholdDays = rule.thresholdDays ?? 30;
  const latest = await TechnicalSnapshot.findOne().sort({ checkedAt: -1 });
  if (!latest?.sslExpiryDate) return null;
  const daysUntil = Math.ceil((new Date(latest.sslExpiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (daysUntil <= thresholdDays) {
    return `SSL certificate expires in ${daysUntil} day(s)`;
  }
  return null;
};

const EVALUATORS: Record<string, (rule: IMarketingAutomationRule) => Promise<string | null>> = {
  trafficDrop: evaluateTrafficDrop,
  rankDrop: evaluateRankDrop,
  taskOverdue: evaluateTaskOverdue,
  sslExpiring: evaluateSslExpiring,
};

/**
 * Batch evaluates all active automation rules against live operational data.
 * Executes configured actions (sending notifications, auto-creating SEO tasks)
 * for each triggered condition.
 * 
 * @returns Object with count of rules triggered
 */
const runRules = async (): Promise<{ triggered: number }> => {
  const rules = await AutomationRule.find({ isActive: true });
  let triggeredCount = 0;

  for (const rule of rules) {
    const evaluator = EVALUATORS[rule.triggerType];
    if (!evaluator) continue;

    const message = await evaluator(rule);
    if (!message) continue;

    triggeredCount += 1;
    rule.lastTriggeredAt = new Date();
    await rule.save();

    for (const action of rule.actions) {
      if (action.type === 'notify') {
        await NotificationService.notifyAutomation(rule.name, message, rule._id?.toString());
      } else if (action.type === 'createTask') {
        await createAutomationTask(rule.name, message, action.priority ?? 'Medium');
      }
    }
  }

  return { triggered: triggeredCount };
};

export const AutomationService = {
  createRule,
  getAllRules,
  updateRule,
  deleteRule,
  runRules,
};

