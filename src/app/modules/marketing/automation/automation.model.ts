import { Schema, model } from 'mongoose';
import { IMarketingAutomationRule } from './automation.interface';

/**
 * Subdocument schema defining an action associated with an automation rule.
 */
const actionSchema = new Schema(
  {
    type: { type: String, enum: ['notify', 'createTask'], required: true },
    priority: { type: String, enum: ['Critical', 'High', 'Medium', 'Low'] },
  },
  { _id: false }
);

/**
 * Mongoose schema for marketing automation rules.
 * Monitors operational telemetry, SEO rankings, and site health to trigger automated interventions.
 */
const automationRuleSchema = new Schema<IMarketingAutomationRule>(
  {
    name: { type: String, required: true, trim: true },
    triggerType: { type: String, enum: ['trafficDrop', 'rankDrop', 'taskOverdue', 'sslExpiring'], required: true },
    thresholdPercent: { type: Number },
    thresholdPositions: { type: Number },
    thresholdDays: { type: Number },
    actions: { type: [actionSchema], default: [] },
    isActive: { type: Boolean, default: true },
    lastTriggeredAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const AutomationRule = model<IMarketingAutomationRule>('MarketingAutomationRule', automationRuleSchema);

