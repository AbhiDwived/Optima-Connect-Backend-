import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { Lead, LeadActivity } from './lead.model';
import { ILead, ILeadActivity, TPipelineStage } from './lead.interface';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { TrashService } from '../trash/trash.service';

interface IUtmParams {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrer?: string;
}

/**
 * Automatically creates a CRM lead when a customer submits a contact form.
 * Preserves the source contact ID and any attribution UTM parameters.
 * 
 * @param contact Inbound contact form payload
 * @param utm Optional UTM acquisition parameters
 * @returns The newly created Lead document
 */
const createFromContact = async (
  contact: {
    _id?: unknown;
    name: string;
    email: string;
    phone?: string;
    message: string;
  },
  utm?: IUtmParams
): Promise<ILead> => {
  return await Lead.create({
    sourceType: 'contactForm',
    sourceContactId: contact._id ? String(contact._id) : undefined,
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
    message: contact.message,
    pipelineStage: 'New',
    ...utm,
  });
};

/**
 * Automatically creates a CRM lead when a commercial buyer submits a product inquiry / RFQ.
 * Links the inquiry record ID and preserves the target product name.
 * 
 * @param inquiry Inbound product inquiry payload
 * @param utm Optional UTM acquisition parameters
 * @returns The newly created Lead document
 */
const createFromInquiry = async (
  inquiry: {
    _id?: unknown;
    name: string;
    email: string;
    phone: string;
    productName?: string;
    message?: string;
  },
  utm?: IUtmParams
): Promise<ILead> => {
  return await Lead.create({
    sourceType: 'inquiry',
    sourceInquiryId: inquiry._id ? String(inquiry._id) : undefined,
    name: inquiry.name,
    email: inquiry.email,
    phone: inquiry.phone,
    productName: inquiry.productName,
    message: inquiry.message,
    pipelineStage: 'New',
    ...utm,
  });
};

/**
 * Manually creates a new CRM lead from the admin panel and records an audit log.
 * 
 * @param payload Lead details
 * @param userId Admin user ID
 * @param userName Admin user name
 * @returns The newly created Lead document
 */
const createLead = async (
  payload: Partial<ILead>,
  userId?: string,
  userName?: string
): Promise<ILead> => {
  const lead = await Lead.create({
    ...payload,
    sourceType: payload.sourceType ?? 'manual',
    createdBy: userId,
  });
  await ActivityLogService.logActivity({
    module: 'crm',
    action: 'created',
    entityType: 'lead',
    entityId: lead._id?.toString(),
    summary: `Added lead "${lead.name}"`,
    actorId: userId,
    actorName: userName,
  });
  return lead;
};

/**
 * Retrieves leads with support for filtering by pipeline stage, source type, and search keyword.
 * 
 * @param filters Query filter parameters
 * @returns Matching Lead documents sorted newest first
 */
const getAllLeads = async (filters: { stage?: string; sourceType?: string; search?: string }): Promise<ILead[]> => {
  const query: Record<string, unknown> = {};
  if (filters.stage) query.pipelineStage = filters.stage;
  if (filters.sourceType) query.sourceType = filters.sourceType;
  if (filters.search) {
    query.$or = [
      { name: { $regex: filters.search, $options: 'i' } },
      { email: { $regex: filters.search, $options: 'i' } },
      { companyName: { $regex: filters.search, $options: 'i' } },
    ];
  }
  return await Lead.find(query).sort({ createdAt: -1 });
};

/**
 * Retrieves full lead details along with its chronological timeline of sales interactions.
 * 
 * @param id Lead database ID
 * @returns Object containing lead document and activities array
 * @throws AppError 404 if not found
 */
const getLeadDetail = async (id: string) => {
  const lead = await Lead.findById(id);
  if (!lead) {
    throw new AppError(httpStatus.NOT_FOUND, 'Lead not found');
  }
  const activities = await LeadActivity.find({ leadId: id }).sort({ createdAt: -1 });
  return { lead, activities };
};

/**
 * Updates lead fields and automatically logs a 'stageChange' activity if pipeline stage was modified.
 * 
 * @param id Lead database ID
 * @param payload Updated fields
 * @param userId Admin user ID
 * @param userName Admin user name
 * @returns The updated Lead document
 * @throws AppError 404 if not found
 */
const updateLead = async (
  id: string,
  payload: Partial<ILead>,
  userId?: string,
  userName?: string
): Promise<ILead> => {
  const lead = await Lead.findById(id);
  if (!lead) {
    throw new AppError(httpStatus.NOT_FOUND, 'Lead not found');
  }

  if (payload.pipelineStage && payload.pipelineStage !== lead.pipelineStage) {
    await LeadActivity.create({
      leadId: id,
      type: 'stageChange',
      previousStage: lead.pipelineStage,
      newStage: payload.pipelineStage,
      actorId: userId,
      actorName: userName,
    });
  }

  Object.assign(lead, payload);
  await lead.save();

  await ActivityLogService.logActivity({
    module: 'crm',
    action: 'updated',
    entityType: 'lead',
    entityId: lead._id?.toString(),
    summary: `Updated lead "${lead.name}"`,
    actorId: userId,
    actorName: userName,
  });

  return lead;
};

/**
 * Appends an interaction note or schedules a follow-up reminder for a lead.
 * 
 * @param leadId Lead database ID
 * @param type Interaction type ('callNote', 'emailNote', 'whatsappNote', 'reminderSet')
 * @param body Free-form notes or call minutes
 * @param remindAt Optional reminder trigger date
 * @param userId Actor ID
 * @param userName Actor name
 * @returns The newly created LeadActivity document
 */
const addActivity = async (
  leadId: string,
  type: ILeadActivity['type'],
  body: string | undefined,
  remindAt: Date | undefined,
  userId?: string,
  userName?: string
): Promise<ILeadActivity> => {
  const lead = await Lead.findById(leadId);
  if (!lead) {
    throw new AppError(httpStatus.NOT_FOUND, 'Lead not found');
  }
  return await LeadActivity.create({
    leadId,
    type,
    body,
    remindAt,
    actorId: userId,
    actorName: userName,
  });
};

/**
 * Soft-deletes a lead by moving its state snapshot to the trash collection before deletion.
 * 
 * @param id Lead database ID
 * @param userId Actor ID
 * @param userName Actor name
 * @throws AppError 404 if not found
 */
const deleteLead = async (id: string, userId?: string, userName?: string): Promise<void> => {
  const lead = await Lead.findById(id);
  if (!lead) {
    throw new AppError(httpStatus.NOT_FOUND, 'Lead not found');
  }
  await TrashService.moveToTrash('lead', lead.name, lead.toObject() as unknown as Record<string, unknown>, userId, userName);
  await Lead.findByIdAndDelete(id);
  await ActivityLogService.logActivity({
    module: 'crm',
    action: 'deleted',
    entityType: 'lead',
    entityId: id,
    summary: `Moved lead "${lead.name}" to Trash`,
    actorId: userId,
    actorName: userName,
  });
};

/**
 * Generates an executive summary of sales pipeline stages and recent acquisition velocity.
 * 
 * @returns Summary object with total leads, byStage counts, and new leads added in the last 7 days
 */
const getSummary = async () => {
  const leads = await Lead.find();
  const stages: TPipelineStage[] = ['New', 'Contacted', 'Qualified', 'Quoted', 'Won', 'Lost'];
  const byStage: Record<string, number> = {};
  stages.forEach((s) => {
    byStage[s] = leads.filter((l) => l.pipelineStage === s).length;
  });

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const newThisWeek = leads.filter((l) => l.createdAt && new Date(l.createdAt) >= sevenDaysAgo).length;

  return { total: leads.length, byStage, newThisWeek };
};

export const LeadService = {
  createFromContact,
  createFromInquiry,
  createLead,
  getAllLeads,
  getLeadDetail,
  updateLead,
  addActivity,
  deleteLead,
  getSummary,
};

