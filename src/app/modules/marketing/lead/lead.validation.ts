import { z } from 'zod';

/**
 * Zod validation schema for creating a new lead manually.
 * Requires at least the prospect's name; other contact fields are optional.
 */
const createLeadValidationSchema = z.object({
  body: z.object({
    name: z.string({ required_error: 'Name is required' }).min(1),
    email: z.string().optional(),
    phone: z.string().optional(),
    companyName: z.string().optional(),
    message: z.string().optional(),
    pipelineStage: z.enum(['New', 'Contacted', 'Qualified', 'Quoted', 'Won', 'Lost']).optional(),
    assigneeLabel: z.string().optional(),
  }),
});

/**
 * Zod validation schema for updating lead profile or pipeline stage.
 */
const updateLeadValidationSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    email: z.string().optional(),
    phone: z.string().optional(),
    companyName: z.string().optional(),
    message: z.string().optional(),
    pipelineStage: z.enum(['New', 'Contacted', 'Qualified', 'Quoted', 'Won', 'Lost']).optional(),
    assigneeLabel: z.string().optional(),
  }),
});

/**
 * Zod validation schema for appending an interaction note or setting a follow-up reminder.
 */
const addActivityValidationSchema = z.object({
  body: z.object({
    type: z.enum(['callNote', 'emailNote', 'whatsappNote', 'reminderSet']),
    body: z.string().optional(),
    remindAt: z.string().optional(),
  }),
});

export const LeadValidation = {
  createLeadValidationSchema,
  updateLeadValidationSchema,
  addActivityValidationSchema,
};

