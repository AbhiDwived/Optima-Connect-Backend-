import { z } from 'zod';

const channelEnum = z.enum(['google', 'meta', 'linkedin', 'whatsapp', 'email', 'sms', 'marketplacePromotion']);

/**
 * Zod validation schema for creating a new marketing campaign.
 * Requires core identifiers, budget/spend, date duration, and resulting sales.
 */
const createCampaignValidationSchema = z.object({
  body: z.object({
    channel: channelEnum,
    name: z.string({ required_error: 'Campaign name is required' }).min(1),
    budget: z.number().optional(),
    spend: z.number({ required_error: 'Spend is required' }),
    clicks: z.number().optional(),
    impressions: z.number().optional(),
    leads: z.number().optional(),
    sales: z.number({ required_error: 'Sales is required' }),
    dateStart: z.string({ required_error: 'Start date is required' }),
    dateEnd: z.string({ required_error: 'End date is required' }),
    linkedKeywordId: z.string().optional(),
    linkedLandingPage: z.string().optional(),
    notes: z.string().optional(),
  }),
});

/**
 * Zod validation schema for updating an existing campaign.
 * All fields are optional to support partial edits.
 */
const updateCampaignValidationSchema = z.object({
  body: z.object({
    channel: channelEnum.optional(),
    name: z.string().min(1).optional(),
    budget: z.number().optional(),
    spend: z.number().optional(),
    clicks: z.number().optional(),
    impressions: z.number().optional(),
    leads: z.number().optional(),
    sales: z.number().optional(),
    dateStart: z.string().optional(),
    dateEnd: z.string().optional(),
    linkedKeywordId: z.string().optional(),
    linkedLandingPage: z.string().optional(),
    notes: z.string().optional(),
  }),
});

export const CampaignValidation = {
  createCampaignValidationSchema,
  updateCampaignValidationSchema,
};

