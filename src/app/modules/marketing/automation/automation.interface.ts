import { Types } from 'mongoose';

/**
 * System event or anomaly triggers evaluated by the automation engine:
 * - 'trafficDrop': Significant week-over-week drop in organic sessions.
 * - 'rankDrop': Keyword ranking drop exceeding a threshold of positions.
 * - 'taskOverdue': SEO task past due date without completion.
 * - 'sslExpiring': Domain SSL certificate nearing expiry date.
 */
export type TTriggerType = 'trafficDrop' | 'rankDrop' | 'taskOverdue' | 'sslExpiring';

/**
 * Supported automated actions executed when a trigger condition evaluates true:
 * - 'notify': Emits a system notification to marketing users.
 * - 'createTask': Automatically provisions an action item in the SEO task board.
 */
export type TActionType = 'notify' | 'createTask';

/**
 * Executable response action paired with an automation rule.
 */
export interface IAutomationAction {
  type: TActionType;
  priority?: 'Critical' | 'High' | 'Medium' | 'Low';
}

/**
 * Configuration schema for an automated monitoring rule.
 * 
 * Fields:
 * - 'triggerType': Metric condition to monitor.
 * - 'thresholdPercent' / 'thresholdPositions' / 'thresholdDays': Sensitivity parameters.
 * - 'actions': List of tasks to create or notifications to send upon triggering.
 * - 'isActive': Toggle switch to pause or enable evaluation.
 * - 'lastTriggeredAt': Timestamp of the most recent rule execution.
 */
export interface IMarketingAutomationRule {
  _id?: string;
  name: string;
  triggerType: TTriggerType;
  thresholdPercent?: number;
  thresholdPositions?: number;
  thresholdDays?: number;
  actions: IAutomationAction[];
  isActive: boolean;
  lastTriggeredAt?: Date;
  createdBy?: Types.ObjectId;
  createdAt?: Date;
}

