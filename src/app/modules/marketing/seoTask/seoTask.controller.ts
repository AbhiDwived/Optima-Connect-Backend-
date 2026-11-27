import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { SeoTaskService } from './seoTask.service';

/**
 * Controller handler to seed the entire 10-phase enterprise SEO roadmap.
 *
 * Context & Behavior:
 * - Triggered during initial deployment or roadmap resets.
 * - Seeds phases into SeoPhase and all standard SEO tasks into SeoTask without duplicating records.
 * - Returns the count and summary of seeded tasks with HTTP 200 OK.
 */
const seedPlan = catchAsync(async (req: Request, res: Response) => {
  const result = await SeoTaskService.seedPlan();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'SEO plan seeded successfully',
    data: result,
  });
});

/**
 * Controller handler to create a single custom SEO task.
 *
 * Context & Behavior:
 * - Accepts validated task parameters in `req.body` (title, phaseNumber, priority, toolNeeded, etc.).
 * - Captures the creator's identity via `req.user._id` to ensure accountability.
 * - Returns the newly created task document with HTTP 201 CREATED status.
 */
const createTask = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const result = await SeoTaskService.createTask(req.body, userId);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Task created successfully',
    data: result,
  });
});

/**
 * Controller handler to list all SEO tasks across phases.
 *
 * Context & Behavior:
 * - Fetches tasks ordered by phase and task sequence number.
 * - Supplies marketing dashboards, kanban boards, and Gantt charts with operational task data.
 * - Returns the array of tasks with HTTP 200 OK.
 */
const getAllTasks = catchAsync(async (req: Request, res: Response) => {
  const result = await SeoTaskService.getAllTasks();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Tasks retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to fetch a comprehensive task detail view.
 *
 * Context & Behavior:
 * - Extracts task ID from route parameter `req.params.id`.
 * - Aggregates task attributes along with associated subtasks, comments, dependencies, and audit changelog.
 * - Returns the composite task detail object with HTTP 200 OK.
 */
const getTaskDetail = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await SeoTaskService.getTaskDetail(id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Task detail retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to update an existing SEO task.
 *
 * Context & Behavior:
 * - Identifies target task via `req.params.id`.
 * - Extracts mutation payload from `req.body`.
 * - Captures editor attribution through `req.user._id` and `req.user.name`/`req.user.email`.
 * - Automatically registers changelog entries for tracked fields (status, priority, dependencies).
 * - Returns the updated task record with HTTP 200 OK.
 */
const updateTask = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await SeoTaskService.updateTask(id, req.body, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Task updated successfully',
    data: result,
  });
});

/**
 * Controller handler to delete an SEO task.
 *
 * Context & Behavior:
 * - Identifies target task via `req.params.id`.
 * - Cascades cleanup across associated subtasks, comments, and change logs.
 * - Returns HTTP 200 OK with null payload.
 */
const deleteTask = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  await SeoTaskService.deleteTask(id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Task deleted successfully',
    data: null,
  });
});

/**
 * Controller handler to execute bulk mutations on multiple tasks.
 *
 * Context & Behavior:
 * - Extracts `taskIds`, `action` ('setOwner', 'setStatus', 'setPriority', 'addLabel', 'delete'), and `value` from `req.body`.
 * - Attaches operator ID `req.user._id` for audit logging.
 * - Returns execution metrics (e.g. modified count) with HTTP 200 OK.
 */
const bulkAction = catchAsync(async (req: Request, res: Response) => {
  const { taskIds, action, value } = req.body;
  const userId = req.user?._id;
  const result = await SeoTaskService.bulkAction(taskIds, action, value, userId);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Bulk action applied successfully',
    data: result,
  });
});

/**
 * Controller handler to append a collaboration comment to an SEO task.
 *
 * Context & Behavior:
 * - Identifies parent task via `req.params.id`.
 * - Extracts comment text from `req.body.body`.
 * - Captures commenter credentials from `req.user._id` and `req.user.name`/`req.user.email`.
 * - Increments `commentsCount` on the parent task.
 * - Returns the created comment document with HTTP 201 CREATED status.
 */
const addComment = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { body } = req.body;
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email || 'Admin';
  const result = await SeoTaskService.addComment(id, body, userName, userId);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Comment added successfully',
    data: result,
  });
});

/**
 * Controller handler to remove a comment from a task discussion thread.
 *
 * Context & Behavior:
 * - Extracts parent task ID `req.params.id` and comment ID `req.params.commentId`.
 * - Deletes the comment and decrements parent task's `commentsCount`.
 * - Returns HTTP 200 OK with null payload.
 */
const deleteComment = catchAsync(async (req: Request, res: Response) => {
  const { id, commentId } = req.params;
  await SeoTaskService.deleteComment(id, commentId);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Comment deleted successfully',
    data: null,
  });
});

/**
 * Controller handler to log working hours against an SEO task.
 *
 * Context & Behavior:
 * - Target task specified by `req.params.id`.
 * - Hours spent and optional work summary passed in `req.body` (`hours`, `note`).
 * - Attaches operator ID `req.user._id` and name `req.user.name`/`req.user.email`.
 * - Accumulates logged hours onto task's `actualHours` total.
 * - Returns the updated task with HTTP 201 CREATED status.
 */
const logTime = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { hours, note } = req.body;
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email || 'Admin';
  const result = await SeoTaskService.logTime(id, hours, note, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Time logged successfully',
    data: result,
  });
});

/**
 * Controller handler to add a checklist subtask to an SEO task.
 *
 * Context & Behavior:
 * - Target parent task identified via `req.params.id`.
 * - Subtask title and display sequence extracted from `req.body`.
 * - Increments parent task's `subtasksCount`.
 * - Returns the created subtask with HTTP 201 CREATED status.
 */
const addSubtask = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { title, order } = req.body;
  const result = await SeoTaskService.addSubtask(id, title, order ?? 0);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Subtask added successfully',
    data: result,
  });
});

/**
 * Controller handler to modify a checklist subtask item.
 *
 * Context & Behavior:
 * - Identifies parent task and subtask through `req.params.id` and `req.params.subtaskId`.
 * - Receives update payload in `req.body` (e.g. toggling `isDone: true/false` or editing `title`).
 * - Automatically recalculates parent task's `completionPercentage` based on completed subtasks ratio.
 * - Returns updated subtask with HTTP 200 OK.
 */
const updateSubtask = catchAsync(async (req: Request, res: Response) => {
  const { id, subtaskId } = req.params;
  const result = await SeoTaskService.updateSubtask(id, subtaskId, req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Subtask updated successfully',
    data: result,
  });
});

/**
 * Controller handler to delete a checklist subtask.
 *
 * Context & Behavior:
 * - Identifies subtask via `req.params.id` and `req.params.subtaskId`.
 * - Removes subtask and decrements parent task's `subtasksCount`.
 * - Returns HTTP 200 OK with null payload.
 */
const deleteSubtask = catchAsync(async (req: Request, res: Response) => {
  const { id, subtaskId } = req.params;
  await SeoTaskService.deleteSubtask(id, subtaskId);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Subtask deleted successfully',
    data: null,
  });
});

/**
 * Controller handler to dry-run preview an external CSV/JSON task dataset.
 *
 * Context & Behavior:
 * - Receives raw dataset rows in `req.body.rows`.
 * - Parses and runs validation checks to identify valid records vs validation errors prior to saving.
 * - Returns dry-run statistics and preview rows with HTTP 200 OK.
 */
const importPreview = catchAsync(async (req: Request, res: Response) => {
  const { rows } = req.body;
  const result = await SeoTaskService.importPreview(rows);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Import preview generated successfully',
    data: result,
  });
});

/**
 * Controller handler to persist validated external task records into the database.
 *
 * Context & Behavior:
 * - Receives validated dataset rows in `req.body.rows`.
 * - Attaches importing user ID from `req.user._id`.
 * - Executes bulk upsert operations and returns import summary with HTTP 200 OK.
 */
const importCommit = catchAsync(async (req: Request, res: Response) => {
  const { rows } = req.body;
  const userId = req.user?._id;
  const result = await SeoTaskService.importCommit(rows, userId);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Import committed successfully',
    data: result,
  });
});

export const SeoTaskController = {
  seedPlan,
  createTask,
  getAllTasks,
  getTaskDetail,
  updateTask,
  deleteTask,
  bulkAction,
  addComment,
  deleteComment,
  logTime,
  addSubtask,
  updateSubtask,
  deleteSubtask,
  importPreview,
  importCommit,
};

