import { z } from 'zod';

// Validates required banner type, priority range (1-10), and transforms empty string inputs into undefined
const createBannerValidationSchema = z.object({
  body: z.object({
    title: z.string().optional().default(''),
    subtitle: z.string().optional(),
    imageUrl: z.string().optional().default(''),
    buttonText: z.string().optional(),
    buttonLink: z.string().optional(),
    titleColor: z.string().optional(),
    subtitleColor: z.string().optional(),
    type: z.string({ required_error: 'Banner type is required' }),
    position: z.enum(['left', 'right', 'top', 'bottom', 'center']).optional().nullable().or(z.literal('')).transform(v => v || undefined),
    size: z.enum(['small', 'medium', 'large', 'full']).optional().nullable().or(z.literal('')).transform(v => v || undefined),
    priority: z.number().min(1).max(10).optional(),
    startDate: z.string().optional().nullable().or(z.literal('')).transform(v => v || undefined),
    endDate: z.string().optional().nullable().or(z.literal('')).transform(v => v || undefined),
    displayDuration: z.number().optional(),
    targetAudience: z.enum(['new_visitors', 'returning_customers', 'cart_abandoners', 'all']).optional().nullable().or(z.literal('')).transform(v => v || undefined),
    categoryId: z.string().optional(),
    sellerId: z.string().optional(),
    triggerType: z.enum(['time_delay', 'scroll_percentage', 'exit_intent', 'page_load']).optional().nullable().or(z.literal('')).transform(v => v || undefined),
    triggerValue: z.number().optional(),
    dismissible: z.boolean().optional(),
    autoHide: z.boolean().optional(),
    gridPosition: z.number().min(1).max(4).optional(),
  }),
});

// Validates optional update fields, ensuring priority stays within 1-10 and enums are valid if supplied
const updateBannerValidationSchema = z.object({
  body: z.object({
    title: z.string().optional().default(''),
    subtitle: z.string().optional(),
    imageUrl: z.string().optional(),
    buttonText: z.string().optional(),
    buttonLink: z.string().optional(),
    titleColor: z.string().optional(),
    subtitleColor: z.string().optional(),
    type: z.string().optional(),
    position: z.enum(['left', 'right', 'top', 'bottom', 'center']).optional().nullable().or(z.literal('')).transform(v => v || undefined),
    size: z.enum(['small', 'medium', 'large', 'full']).optional().nullable().or(z.literal('')).transform(v => v || undefined),
    priority: z.number().min(1).max(10).optional(),
    startDate: z.string().optional().nullable().or(z.literal('')).transform(v => v || undefined),
    endDate: z.string().optional().nullable().or(z.literal('')).transform(v => v || undefined),
    displayDuration: z.number().optional(),
    targetAudience: z.enum(['new_visitors', 'returning_customers', 'cart_abandoners', 'all']).optional().nullable().or(z.literal('')).transform(v => v || undefined),
    categoryId: z.string().optional(),
    sellerId: z.string().optional(),
    triggerType: z.enum(['time_delay', 'scroll_percentage', 'exit_intent', 'page_load']).optional().nullable().or(z.literal('')).transform(v => v || undefined),
    triggerValue: z.number().optional(),
    dismissible: z.boolean().optional(),
    autoHide: z.boolean().optional(),
    gridPosition: z.number().min(1).max(4).optional(),
    isActive: z.boolean().optional(),
  }),
});

export const BannerValidation = {
  createBannerValidationSchema,
  updateBannerValidationSchema,
};