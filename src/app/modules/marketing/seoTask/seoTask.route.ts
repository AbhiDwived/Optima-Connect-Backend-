import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { SeoTaskController } from './seoTask.controller';
import { SeoTaskValidation } from './seoTask.validation';

const router = express.Router();

/**
 * Route: POST /api/v1/marketing/seo-task/seed
 * Purpose: Initialize or reset the comprehensive 10-phase enterprise SEO roadmap from predefined seed definitions.
 * Access Control: Restricted to users with 'marketing' role (and superAdmin/admin).
 */
router.post('/seed', auth('marketing'), SeoTaskController.seedPlan);

/**
 * Route: POST /api/v1/marketing/seo-task
 * Purpose: Create an individual custom SEO task with specified phase, deliverable, priority, and ownership.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates payload structure using `createTaskValidationSchema`.
 */
router.post(
  '/',
  auth('marketing'),
  validateRequest(SeoTaskValidation.createTaskValidationSchema),
  SeoTaskController.createTask
);

/**
 * Route: GET /api/v1/marketing/seo-task
 * Purpose: Retrieve a paginated, filterable list of SEO tasks (by phase, status, priority, sprint, labels, owner).
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/', auth('marketing'), SeoTaskController.getAllTasks);

/**
 * Route: POST /api/v1/marketing/seo-task/import/preview
 * Purpose: Parse and dry-run validate external CSV/JSON task records before committing to the database.
 * Access Control: Restricted to 'marketing' role.
 */
router.post('/import/preview', auth('marketing'), SeoTaskController.importPreview);

/**
 * Route: POST /api/v1/marketing/seo-task/import/commit
 * Purpose: Execute bulk insertion/upsertion of validated task import batches.
 * Access Control: Restricted to 'marketing' role.
 */
router.post('/import/commit', auth('marketing'), SeoTaskController.importCommit);

/**
 * Route: POST /api/v1/marketing/seo-task/bulk
 * Purpose: Perform mass operations (batch status updates, reassignment, label additions, or mass deletion) across multiple tasks.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates task ID array and action command using `bulkActionValidationSchema`.
 */
router.post(
  '/bulk',
  auth('marketing'),
  validateRequest(SeoTaskValidation.bulkActionValidationSchema),
  SeoTaskController.bulkAction
);

/**
 * Route: GET /api/v1/marketing/seo-task/:id
 * Purpose: Retrieve complete task details including subtasks, comment stream, dependency links, and changelog audit trail.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/:id', auth('marketing'), SeoTaskController.getTaskDetail);

/**
 * Route: PUT /api/v1/marketing/seo-task/:id
 * Purpose: Update task attributes (e.g. status, priority, percentage, dependencies) and record an audit changelog entry.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates update payload using `updateTaskValidationSchema`.
 */
router.put(
  '/:id',
  auth('marketing'),
  validateRequest(SeoTaskValidation.updateTaskValidationSchema),
  SeoTaskController.updateTask
);

/**
 * Route: DELETE /api/v1/marketing/seo-task/:id
 * Purpose: Permanently remove an SEO task and clean up associated subtasks, comments, and changelogs.
 * Access Control: Restricted to 'marketing' role.
 */
router.delete('/:id', auth('marketing'), SeoTaskController.deleteTask);

/**
 * Route: POST /api/v1/marketing/seo-task/:id/comments
 * Purpose: Post a collaborative comment or update on a task.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates comment body using `addCommentValidationSchema`.
 */
router.post(
  '/:id/comments',
  auth('marketing'),
  validateRequest(SeoTaskValidation.addCommentValidationSchema),
  SeoTaskController.addComment
);

/**
 * Route: DELETE /api/v1/marketing/seo-task/:id/comments/:commentId
 * Purpose: Remove an individual comment from a task thread and decrement the task's cached comment counter.
 * Access Control: Restricted to 'marketing' role.
 */
router.delete('/:id/comments/:commentId', auth('marketing'), SeoTaskController.deleteComment);

/**
 * Route: POST /api/v1/marketing/seo-task/:id/time-log
 * Purpose: Log dedicated working hours spent on this task, attributing effort to the authenticated operator.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates positive hours and optional note using `logTimeValidationSchema`.
 */
router.post(
  '/:id/time-log',
  auth('marketing'),
  validateRequest(SeoTaskValidation.logTimeValidationSchema),
  SeoTaskController.logTime
);

/**
 * Route: POST /api/v1/marketing/seo-task/:id/subtasks
 * Purpose: Add a new checklist item to an SEO task.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates subtask title and sequence order using `addSubtaskValidationSchema`.
 */
router.post(
  '/:id/subtasks',
  auth('marketing'),
  validateRequest(SeoTaskValidation.addSubtaskValidationSchema),
  SeoTaskController.addSubtask
);

/**
 * Route: PUT /api/v1/marketing/seo-task/:id/subtasks/:subtaskId
 * Purpose: Toggle completion status or rename an individual subtask checklist item.
 * Access Control: Restricted to 'marketing' role.
 */
router.put('/:id/subtasks/:subtaskId', auth('marketing'), SeoTaskController.updateSubtask);

/**
 * Route: DELETE /api/v1/marketing/seo-task/:id/subtasks/:subtaskId
 * Purpose: Remove a subtask checklist item and decrement the task's subtasks count.
 * Access Control: Restricted to 'marketing' role.
 */
router.delete('/:id/subtasks/:subtaskId', auth('marketing'), SeoTaskController.deleteSubtask);

export const SeoTaskRoutes = router;

