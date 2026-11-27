import { Types } from 'mongoose';

/** Supported sub-modules eligible for automated reporting compilation */
export type TReportModule = 'tasks' | 'keywords' | 'traffic' | 'backlinks';

/**
 * Reusable report blueprint defining which marketing data modules
 * should be pulled together during automated or scheduled report runs.
 */
export interface IMarketingReportTemplate {
  _id?: string;
  name: string;
  moduleSelection: TReportModule[];
  createdBy?: Types.ObjectId;
  createdAt?: Date;
}

/**
 * Immutable historical snapshot capturing compiled marketing performance
 * across selected modules for a specific calendar window.
 */
export interface IMarketingReportSnapshot {
  _id?: string;
  name: string;
  periodStart: Date;
  periodEnd: Date;
  templateId?: Types.ObjectId;
  templateName?: string;
  moduleSelection: TReportModule[];
  sections: Record<string, unknown>;
  generatedBy?: Types.ObjectId;
  generatedByName?: string;
  generatedAt?: Date;
  shareToken?: string | null;
  shareTokenCreatedAt?: Date | null;
}
