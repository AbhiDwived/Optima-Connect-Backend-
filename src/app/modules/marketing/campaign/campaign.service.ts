import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { Campaign } from './campaign.model';
import { ICampaign, TCampaignChannel } from './campaign.interface';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { TrashService } from '../trash/trash.service';

/**
 * Creates a new marketing campaign and records an audit log entry.
 * 
 * @param payload Campaign details and initial metrics
 * @param userId ID of the admin user creating the campaign
 * @param userName Display name or email of the admin
 * @returns The newly created Campaign document
 */
const createCampaign = async (
  payload: Partial<ICampaign>,
  userId?: string,
  userName?: string
): Promise<ICampaign> => {
  const campaign = await Campaign.create({ ...payload, source: 'manual', createdBy: userId });
  await ActivityLogService.logActivity({
    module: 'campaigns',
    action: 'created',
    entityType: 'campaign',
    entityId: campaign._id?.toString(),
    summary: `Added ${campaign.channel} campaign "${campaign.name}"`,
    actorId: userId,
    actorName: userName,
  });
  return campaign;
};

/**
 * Retrieves campaigns with optional channel and start date boundaries.
 * 
 * @param filters Object with optional channel, from, to date strings
 * @returns Array of campaign documents sorted latest first
 */
const getAllCampaigns = async (filters: { channel?: string; from?: string; to?: string }): Promise<ICampaign[]> => {
  const query: Record<string, unknown> = {};
  if (filters.channel) query.channel = filters.channel;
  if (filters.from || filters.to) {
    query.dateStart = {
      ...(filters.from && { $gte: new Date(filters.from) }),
      ...(filters.to && { $lte: new Date(filters.to) }),
    };
  }
  return await Campaign.find(query).sort({ dateStart: -1 });
};

/**
 * Updates an existing campaign document and re-calculates derived metrics.
 * 
 * @param id Campaign database ID
 * @param payload Updated fields
 * @param userId Actor ID
 * @param userName Actor name
 * @returns Updated campaign document
 * @throws AppError 404 if not found
 */
const updateCampaign = async (
  id: string,
  payload: Partial<ICampaign>,
  userId?: string,
  userName?: string
): Promise<ICampaign> => {
  const campaign = await Campaign.findById(id);
  if (!campaign) {
    throw new AppError(httpStatus.NOT_FOUND, 'Campaign not found');
  }
  Object.assign(campaign, payload);
  await campaign.save();
  await ActivityLogService.logActivity({
    module: 'campaigns',
    action: 'updated',
    entityType: 'campaign',
    entityId: campaign._id?.toString(),
    summary: `Updated campaign "${campaign.name}"`,
    actorId: userId,
    actorName: userName,
  });
  return campaign;
};

/**
 * Soft-deletes a campaign by backing it up to the Trash collection before deletion.
 * 
 * @param id Campaign database ID
 * @param userId Actor ID
 * @param userName Actor name
 * @throws AppError 404 if not found
 */
const deleteCampaign = async (id: string, userId?: string, userName?: string): Promise<void> => {
  const campaign = await Campaign.findById(id);
  if (!campaign) {
    throw new AppError(httpStatus.NOT_FOUND, 'Campaign not found');
  }
  await TrashService.moveToTrash(
    'campaign',
    campaign.name,
    campaign.toObject() as unknown as Record<string, unknown>,
    userId,
    userName
  );
  await Campaign.findByIdAndDelete(id);
  await ActivityLogService.logActivity({
    module: 'campaigns',
    action: 'deleted',
    entityType: 'campaign',
    entityId: id,
    summary: `Moved campaign "${campaign.name}" to Trash`,
    actorId: userId,
    actorName: userName,
  });
};

/**
 * Generates an aggregated overview of advertising spend, sales, and ROAS across all channels.
 * 
 * @returns Overview object with totalSpend, totalSales, avgRoas, activeCampaigns, and byChannel breakdown
 */
const getSummary = async () => {
  const campaigns = await Campaign.find();
  const totalSpend = campaigns.reduce((sum, c) => sum + c.spend, 0);
  const totalSales = campaigns.reduce((sum, c) => sum + c.sales, 0);
  const avgRoas = campaigns.length
    ? Math.round((campaigns.reduce((sum, c) => sum + (c.roas ?? 0), 0) / campaigns.length) * 100) / 100
    : null;

  const channels: TCampaignChannel[] = [
    'google',
    'meta',
    'linkedin',
    'whatsapp',
    'email',
    'sms',
    'marketplacePromotion',
  ];
  const byChannel = channels.map((channel) => {
    const chCampaigns = campaigns.filter((c) => c.channel === channel);
    return {
      channel,
      spend: chCampaigns.reduce((sum, c) => sum + c.spend, 0),
      sales: chCampaigns.reduce((sum, c) => sum + c.sales, 0),
      count: chCampaigns.length,
    };
  });

  return { totalSpend, totalSales, avgRoas, activeCampaigns: campaigns.length, byChannel };
};

export const CampaignService = {
  createCampaign,
  getAllCampaigns,
  updateCampaign,
  deleteCampaign,
  getSummary,
};

