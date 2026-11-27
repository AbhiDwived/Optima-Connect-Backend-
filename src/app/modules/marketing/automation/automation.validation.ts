import { z } from 'zod';

const actionSchema = z.object({
  type: z.enum(['notify', 'createTask']),
  priority: z.enum(['Critical', 'High', 'Medium', 'Low']).optional(),
});

/**
 * Zod validation schema for creating an automation monitoring rule.
 * Requires a rule name, trigger type, and at least one actionable response.
 */
const createRuleValidationSchema = z.object({
  body: z.object({
    name: z.string({ required_error: 'Rule name is required' }).min(1),
    triggerType: z.enum(['trafficDrop', 'rankDrop', 'taskOverdue', 'sslExpiring']),
    thresholdPercent: z.number().optional(),
    thresholdPositions: z.number().optional(),
    thresholdDays: z.number().optional(),
    actions: z.array(actionSchema).min(1, 'At least one action is required'),
    isActive: z.boolean().optional(),
  }),
});

export const AutomationValidation = {
  createRuleValidationSchema,
};

