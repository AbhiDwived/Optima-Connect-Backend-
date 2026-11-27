import { z } from 'zod';

// Shared enumeration schemas matching lifecycle and priority definitions
const statusEnum = z.enum(['NotStarted', 'InProgress', 'Blocked', 'Done']);
const priorityEnum = z.enum(['Critical', 'High', 'Medium', 'Low']);

/**
 * Validation schema for creating a new SEO task.
 * Enforces mandatory phase association, sequence numbering, title constraints,
 * execution prerequisites, and assigned responsibility roles.
 */
const createTaskValidationSchema = z.object({
  body: z.object({
    phaseNumber: z.number({ required_error: 'Phase number is required' }).min(0).max(9),
    taskNumber: z.number({ required_error: 'Task number is required' }).positive(),
    title: z.string({ required_error: 'Title is required' }).min(1).max(300),
    requirementToExecute: z.string({ required_error: 'Requirement to execute is required' }).min(1),
    toolNeeded: z.string({ required_error: 'Tool needed is required' }).min(1),
    ownerRole: z.string({ required_error: 'Owner is required' }).min(1),
    deliverable: z.string({ required_error: 'Deliverable is required' }).min(1),
    status: statusEnum.optional(),
    priority: priorityEnum.optional(),
    labels: z.array(z.string()).optional(),
    notes: z.string().optional(),
    dueDate: z.string().optional(),
    estimatedHours: z.number().optional(),
    estimatedCost: z.number().optional(),
    actualCost: z.number().optional(),
    sprint: z.string().optional(),
    epic: z.string().optional(),
    milestone: z.string().optional(),
  }),
});

/**
 * Validation schema for modifying an existing SEO task.
 * Allows partial updates across status, priority, percentage, dependencies, and agile markers,
 * along with an optional changeNote explaining why changes were made.
 */
const updateTaskValidationSchema = z.object({
  body: z.object({
    title: z.string().min(1).max(300).optional(),
    requirementToExecute: z.string().min(1).optional(),
    toolNeeded: z.string().min(1).optional(),
    ownerRole: z.string().min(1).optional(),
    deliverable: z.string().min(1).optional(),
    status: statusEnum.optional(),
    priority: priorityEnum.optional(),
    completionPercentage: z.number().min(0).max(100).optional(),
    labels: z.array(z.string()).optional(),
    notes: z.string().optional(),
    dueDate: z.string().optional(),
    estimatedHours: z.number().optional(),
    actualHours: z.number().optional(),
    estimatedCost: z.number().optional(),
    actualCost: z.number().optional(),
    sprint: z.string().optional(),
    epic: z.string().optional(),
    milestone: z.string().optional(),
    dependsOnTaskIds: z.array(z.string()).optional(),
    blockedByTaskIds: z.array(z.string()).optional(),
    relatedTaskIds: z.array(z.string()).optional(),
    changeNote: z.string().optional(),
  }),
});

/**
 * Validation schema for logging operational work hours against a task.
 * Requires positive hours and optional descriptive work notes.
 */
const logTimeValidationSchema = z.object({
  body: z.object({
    hours: z.number({ required_error: 'Hours is required' }).positive(),
    note: z.string().optional(),
  }),
});

/**
 * Validation schema for executing bulk administrative operations on multiple tasks simultaneously.
 * Supports mass ownership changes, batch status/priority alterations, label additions, or batch deletion.
 */
const bulkActionValidationSchema = z.object({
  body: z.object({
    taskIds: z.array(z.string()).min(1, 'Select at least one task'),
    action: z.enum(['setOwner', 'setStatus', 'setPriority', 'addLabel', 'delete']),
    value: z.string().optional(),
  }),
});

/**
 * Validation schema for posting collaboration comments on a task.
 */
const addCommentValidationSchema = z.object({
  body: z.object({
    body: z.string({ required_error: 'Comment body is required' }).min(1),
  }),
});

/**
 * Validation schema for adding a checklist subtask to an SEO task.
 */
const addSubtaskValidationSchema = z.object({
  body: z.object({
    title: z.string({ required_error: 'Subtask title is required' }).min(1),
    order: z.number().optional(),
  }),
});

export const SeoTaskValidation = {
  createTaskValidationSchema,
  updateTaskValidationSchema,
  bulkActionValidationSchema,
  addCommentValidationSchema,
  addSubtaskValidationSchema,
  logTimeValidationSchema,
};

