import { z } from 'zod';

/** Validates that requested report modules are supported by the reporting engine */
const moduleEnum = z.enum(['tasks', 'keywords', 'traffic', 'backlinks']);

/**
 * Validation schema for saving a report template.
 * Requires a non-empty name and at least one marketing module selected.
 */
const createTemplateValidationSchema = z.object({
  body: z.object({
    name: z.string({ required_error: 'Template name is required' }).min(1),
    moduleSelection: z.array(moduleEnum).min(1, 'Select at least one module'),
  }),
});

/**
 * Validation schema for generating a new marketing report snapshot.
 * Requires ISO date strings for periodStart and periodEnd, with optional
 * template linkage or custom ad-hoc module selections.
 */
const generateReportValidationSchema = z.object({
  body: z.object({
    name: z.string().optional(),
    periodStart: z.string({ required_error: 'Period start is required' }),
    periodEnd: z.string({ required_error: 'Period end is required' }),
    templateId: z.string().optional(),
    moduleSelection: z.array(moduleEnum).optional(),
  }),
});

export const ReportValidation = {
  createTemplateValidationSchema,
  generateReportValidationSchema,
};
