import { Schema, model } from 'mongoose';
import { ILead, ILeadActivity } from './lead.interface';

/**
 * Mongoose schema for marketing and sales leads.
 * Unifies inbound prospective buyer submissions from contact forms, product inquiries, and manual entry.
 */
const leadSchema = new Schema<ILead>(
  {
    sourceType: { type: String, enum: ['contactForm', 'inquiry', 'manual'], required: true },
    sourceContactId: { type: String },
    sourceInquiryId: { type: String },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true },
    phone: { type: String, trim: true },
    companyName: { type: String, trim: true },
    productName: { type: String },
    message: { type: String },
    pipelineStage: {
      type: String,
      enum: ['New', 'Contacted', 'Qualified', 'Quoted', 'Won', 'Lost'],
      default: 'New',
    },
    assigneeLabel: { type: String },
    utmSource: { type: String, trim: true },
    utmMedium: { type: String, trim: true },
    utmCampaign: { type: String, trim: true },
    referrer: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

/**
 * Compound index on pipelineStage and createdAt (descending).
 * Optimizes CRM board columns (Kanban view) and stage-filtered lists.
 */
leadSchema.index({ pipelineStage: 1, createdAt: -1 });

/**
 * Schema for sales interaction logs, stage transition history, and follow-up reminders.
 */
const leadActivitySchema = new Schema<ILeadActivity>(
  {
    leadId: { type: Schema.Types.ObjectId, ref: 'MarketingLead', required: true },
    type: { type: String, enum: ['callNote', 'emailNote', 'whatsappNote', 'stageChange', 'reminderSet'], required: true },
    body: { type: String },
    previousStage: { type: String },
    newStage: { type: String },
    remindAt: { type: Date },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Lead = model<ILead>('MarketingLead', leadSchema);
export const LeadActivity = model<ILeadActivity>('MarketingLeadActivity', leadActivitySchema);

