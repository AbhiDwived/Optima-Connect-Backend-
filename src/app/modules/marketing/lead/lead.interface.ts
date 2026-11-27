import { Types } from 'mongoose';

/**
 * Origin source channel of the CRM lead.
 */
export type TLeadSourceType = 'contactForm' | 'inquiry' | 'manual';

/**
 * Progression stages in the B2B sales pipeline:
 * New -> Contacted -> Qualified -> Quoted -> Won / Lost.
 */
export type TPipelineStage = 'New' | 'Contacted' | 'Qualified' | 'Quoted' | 'Won' | 'Lost';

/**
 * Specific types of CRM activities that can be logged against a lead.
 */
export type TLeadActivityType = 'callNote' | 'emailNote' | 'whatsappNote' | 'stageChange' | 'reminderSet';

/**
 * Core customer lead entity representing prospective buyers and RFQs.
 * Stores contact details, corporate affiliations, pipeline progress, and UTM acquisition tags.
 */
export interface ILead {
  _id?: string;
  sourceType: TLeadSourceType;
  sourceContactId?: string;
  sourceInquiryId?: string;
  name: string;
  email?: string;
  phone?: string;
  companyName?: string;
  productName?: string;
  message?: string;
  pipelineStage: TPipelineStage;
  assigneeLabel?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrer?: string;
  createdBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Chronological timeline entry capturing sales interactions, notes, stage transitions, or follow-up reminders.
 */
export interface ILeadActivity {
  _id?: string;
  leadId: Types.ObjectId;
  type: TLeadActivityType;
  body?: string;
  previousStage?: TPipelineStage;
  newStage?: TPipelineStage;
  remindAt?: Date;
  actorId?: Types.ObjectId;
  actorName?: string;
  createdAt?: Date;
}

