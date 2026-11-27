import { Schema, model } from 'mongoose';
import { IMarketingReportTemplate, IMarketingReportSnapshot } from './report.interface';

/** Field definition enforcing supported marketing module strings */
const moduleSelectionField = {
  type: [String],
  enum: ['tasks', 'keywords', 'traffic', 'backlinks'],
  default: [],
};

/**
 * Report Template Schema
 * Stores customizable report configurations so teams can re-generate consistent
 * weekly or monthly audit decks with one click.
 */
const reportTemplateSchema = new Schema<IMarketingReportTemplate>(
  {
    name: { type: String, required: true, trim: true },
    moduleSelection: moduleSelectionField,
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/**
 * Report Snapshot Schema
 * Captures point-in-time marketing metric aggregations.
 * Features an indexed `shareToken` allowing external stakeholder read-only access
 * without exposing administrative login credentials.
 */
const reportSnapshotSchema = new Schema<IMarketingReportSnapshot>(
  {
    name: { type: String, required: true, trim: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    templateId: { type: Schema.Types.ObjectId, ref: 'MarketingReportTemplate' },
    templateName: { type: String },
    moduleSelection: moduleSelectionField,
    sections: { type: Schema.Types.Mixed, required: true },
    generatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    generatedByName: { type: String },
    generatedAt: { type: Date, default: Date.now },
    shareToken: { type: String, default: null, index: true },
    shareTokenCreatedAt: { type: Date, default: null },
  },
  { timestamps: false }
);

export const ReportTemplate = model<IMarketingReportTemplate>(
  'MarketingReportTemplate',
  reportTemplateSchema
);
export const ReportSnapshot = model<IMarketingReportSnapshot>(
  'MarketingReportSnapshot',
  reportSnapshotSchema
);
