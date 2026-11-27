import httpStatus from 'http-status';
import { Types } from 'mongoose';
import AppError from '../../../errors/AppError';
import { SeoPhaseService } from '../seoPhase/seoPhase.service';
import { seoPhaseSeedData, seoTaskSeedData } from './seoTask.seedData';
import { ISeoTask, ITimeLogEntry, TSeoTaskChangeField } from './seoTask.interface';
import { SeoTask } from './seoTask.model';
import { SeoTaskComment } from './seoTaskComment.model';
import { SeoTaskSubtask } from './seoTaskSubtask.model';
import { SeoTaskChangeLog } from './seoTaskChangeLog.model';
import { ActivityLogService } from '../activityLog/activityLog.service';

/**
 * Strips punctuation, collapses whitespace, and lowercases titles.
 * Used for fuzzy duplicate detection when importing task rosters.
 */
const normalizeTitle = (title: string): string =>
  title.toLowerCase().trim().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ');

/**
 * Seeds or synchronizes the complete 10-phase enterprise SEO roadmap.
 *
 * Why idempotent upserting:
 * When re-deploying or synchronizing the roadmap, existing tasks are updated in place
 * (preserving custom notes, assignee roles, or completion progress if already modified),
 * while newly added roadmap tasks are inserted with 'NotStarted' status and zero percent completion.
 */
const seedPlan = async (): Promise<{ phasesSeeded: number; tasksCreated: number; tasksUpdated: number }> => {
  await SeoPhaseService.upsertPhases(seoPhaseSeedData);

  let tasksCreated = 0;
  let tasksUpdated = 0;

  for (const task of seoTaskSeedData) {
    const existing = await SeoTask.findOne({
      phaseNumber: task.phaseNumber,
      taskNumber: task.taskNumber,
    });

    if (existing) {
      existing.title = task.title;
      existing.requirementToExecute = task.requirementToExecute;
      existing.toolNeeded = task.toolNeeded;
      existing.ownerRole = task.ownerRole;
      existing.deliverable = task.deliverable;
      await existing.save();
      tasksUpdated += 1;
    } else {
      await SeoTask.create({
        ...task,
        status: 'NotStarted',
        completionPercentage: 0,
        labels: [],
        dependsOnTaskIds: [],
        blockedByTaskIds: [],
        relatedTaskIds: [],
      });
      tasksCreated += 1;
    }
  }

  return { phasesSeeded: seoPhaseSeedData.length, tasksCreated, tasksUpdated };
};

/**
 * Creates a standalone custom SEO task outside the standard seed roadmap.
 * Attaches user identity for creation and initial modification audit.
 */
const createTask = async (payload: Partial<ISeoTask>, userId?: string): Promise<ISeoTask> => {
  return await SeoTask.create({
    ...payload,
    ...(userId && { createdBy: userId, updatedBy: userId }),
  });
};


/**
 * Fetches all SEO tasks sorted strictly by roadmap phase and task sequence number.
 */
const getAllTasks = async (): Promise<ISeoTask[]> => {
  return await SeoTask.find().sort({ phaseNumber: 1, taskNumber: 1 });
};

/**
 * Aggregates complete detail for a single SEO task.
 * Concurrently queries subtasks, comments, and audit changelog entries to minimize latency.
 */
const getTaskDetail = async (id: string) => {
  const task = await SeoTask.findById(id);
  if (!task) {
    throw new AppError(httpStatus.NOT_FOUND, 'Task not found');
  }
  const [subtasks, comments, changeLog] = await Promise.all([
    SeoTaskSubtask.find({ taskId: id }).sort({ order: 1 }),
    SeoTaskComment.find({ taskId: id }).sort({ createdAt: 1 }),
    SeoTaskChangeLog.find({ taskId: id }).sort({ createdAt: -1 }),
  ]);
  return { task, subtasks, comments, changeLog };
};

/**
 * Records an immutable mutation entry into `SeoTaskChangeLog` and broadcasts to `ActivityLogService`.
 * Ensures full governance when team members alter critical task workflow properties.
 */
const logChange = async (
  taskId: string,
  field: TSeoTaskChangeField,
  previousValue: unknown,
  newValue: unknown,
  userId?: string,
  userName?: string,
  note?: string,
  taskLabel?: string
) => {
  await SeoTaskChangeLog.create({
    taskId,
    field,
    previousValue,
    newValue,
    changedBy: userId,
    changedByName: userName,
    note,
  });

  await ActivityLogService.logActivity({
    module: 'seo-tasks',
    action: 'fieldChanged',
    entityType: 'seoTask',
    entityId: taskId,
    summary: `${taskLabel ?? 'A task'}: ${field} changed from ${String(previousValue)} to ${String(newValue)}`,
    previousValue,
    newValue,
    actorId: userId,
    actorName: userName,
  });
};

/**
 * Updates an SEO task with business validation and dependency checks.
 *
 * Special Rules & Safeguards:
 * 1. Blocking validation: Transitioning a task into 'Blocked' status REQUIRES a `changeNote` explanation.
 * 2. Dependency check: Transitioning to 'Done' scans `dependsOnTaskIds`. If any dependency is not yet
 *    'Done', a non-blocking warning string is generated and returned to alert the user of potential out-of-order execution.
 * 3. Change detection: Diffs status, priority, and dependency arrays to create granular audit changelog entries.
 * 4. Automatic timestamping: Sets `completedAt` and `completionPercentage = 100` when marked 'Done'.
 */
const updateTask = async (
  id: string,
  payload: Partial<ISeoTask> & { changeNote?: string },
  userId?: string,
  userName?: string
): Promise<{ task: ISeoTask; warning?: string }> => {
  const existing = await SeoTask.findById(id);
  if (!existing) {
    throw new AppError(httpStatus.NOT_FOUND, 'Task not found');
  }

  const { changeNote, ...fields } = payload;

  if (fields.status && fields.status !== existing.status) {
    if (fields.status === 'Blocked' && !changeNote) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        'A reason note is required to mark a task Blocked'
      );
    }
  }

  let warning: string | undefined;
  if (fields.status === 'Done' && existing.status !== 'Done') {
    const dependsOn = existing.dependsOnTaskIds?.length
      ? existing.dependsOnTaskIds
      : fields.dependsOnTaskIds ?? [];
    if (dependsOn.length) {
      const openDependencies = await SeoTask.find({
        _id: { $in: dependsOn },
        status: { $ne: 'Done' },
      }).select('phaseNumber taskNumber title');
      if (openDependencies.length) {
        warning = `This task depends on ${openDependencies.length} task(s) that are not yet Done: ${openDependencies
          .map((t) => `Phase ${t.phaseNumber} Task ${t.taskNumber}`)
          .join(', ')}`;
      }
    }
  }

  const changeEntries: Array<{ field: TSeoTaskChangeField; previous: unknown; next: unknown }> = [];
  if (fields.status && fields.status !== existing.status) {
    changeEntries.push({ field: 'status', previous: existing.status, next: fields.status });
  }
  if (fields.priority && fields.priority !== existing.priority) {
    changeEntries.push({ field: 'priority', previous: existing.priority, next: fields.priority });
  }
  (['dependsOnTaskIds', 'blockedByTaskIds', 'relatedTaskIds'] as const).forEach((key) => {
    if (fields[key] !== undefined) {
      const prev = (existing[key] || []).map(String).sort().join(',');
      const next = (fields[key] || []).map(String).sort().join(',');
      if (prev !== next) {
        changeEntries.push({ field: key, previous: existing[key], next: fields[key] });
      }
    }
  });

  Object.assign(existing, fields, { updatedBy: userId });

  if (fields.status === 'Done' && !existing.completedAt) {
    existing.completedAt = new Date();
    existing.completionPercentage = 100;
  }
  if (fields.status && fields.status !== 'Done') {
    existing.completedAt = undefined;
  }

  await existing.save();

  const taskLabel = `Phase ${existing.phaseNumber} · Task ${existing.taskNumber} — ${existing.title}`;
  await Promise.all(
    changeEntries.map((entry) =>
      logChange(id, entry.field, entry.previous, entry.next, userId, userName, changeNote, taskLabel)
    )
  );

  return { task: existing, warning };
};


/**
 * Permanently deletes an SEO task and cascades deletion to child subtasks, comments, and audit changelogs.
 */
const deleteTask = async (id: string): Promise<void> => {
  await Promise.all([
    SeoTask.findByIdAndDelete(id),
    SeoTaskComment.deleteMany({ taskId: id }),
    SeoTaskSubtask.deleteMany({ taskId: id }),
    SeoTaskChangeLog.deleteMany({ taskId: id }),
  ]);
};

type TBulkAction = 'setOwner' | 'setStatus' | 'setPriority' | 'addLabel' | 'delete';

/**
 * Executes mass operations across an arbitrary array of SEO tasks.
 *
 * Supported Actions:
 * - 'delete': Cascades deletion across tasks and all associated child entities.
 * - 'setOwner' / 'setStatus' / 'setPriority': Updates fields in bulk and tracks editor ID.
 * - 'addLabel': Uses MongoDB `$addToSet` to prevent duplicate tags across tasks.
 */
const bulkAction = async (
  taskIds: string[],
  action: TBulkAction,
  value: string | undefined,
  userId?: string
): Promise<{ modifiedCount: number }> => {
  if (action === 'delete') {
    await Promise.all([
      SeoTask.deleteMany({ _id: { $in: taskIds } }),
      SeoTaskComment.deleteMany({ taskId: { $in: taskIds } }),
      SeoTaskSubtask.deleteMany({ taskId: { $in: taskIds } }),
      SeoTaskChangeLog.deleteMany({ taskId: { $in: taskIds } }),
    ]);
    return { modifiedCount: taskIds.length };
  }

  const update: Record<string, unknown> = { updatedBy: userId };
  if (action === 'setOwner') update.ownerRole = value;
  if (action === 'setStatus') update.status = value;
  if (action === 'setPriority') update.priority = value;

  if (action === 'addLabel' && value) {
    const result = await SeoTask.updateMany(
      { _id: { $in: taskIds } },
      { $addToSet: { labels: value }, $set: { updatedBy: userId } }
    );
    return { modifiedCount: result.modifiedCount };
  }

  const result = await SeoTask.updateMany({ _id: { $in: taskIds } }, { $set: update });
  return { modifiedCount: result.modifiedCount };
};

/**
 * Creates a collaborative discussion comment and atomically increments the parent task's `commentsCount`.
 */
const addComment = async (
  taskId: string,
  body: string,
  authorName: string,
  authorId?: string
) => {
  const comment = await SeoTaskComment.create({ taskId, body, authorName, authorId });
  await SeoTask.findByIdAndUpdate(taskId, { $inc: { commentsCount: 1 } });
  return comment;
};

/**
 * Deletes a discussion comment and atomically decrements the parent task's `commentsCount`.
 */
const deleteComment = async (taskId: string, commentId: string) => {
  await SeoTaskComment.findOneAndDelete({ _id: commentId, taskId });
  await SeoTask.findByIdAndUpdate(taskId, { $inc: { commentsCount: -1 } });
};

/**
 * Logs actual work effort against an SEO task.
 * Appends the time record to `timeLog` array and automatically recalculates `actualHours` total.
 */
const logTime = async (
  taskId: string,
  hours: number,
  note: string | undefined,
  userId?: string,
  userName?: string
) => {
  const task = await SeoTask.findById(taskId);
  if (!task) {
    throw new AppError(httpStatus.NOT_FOUND, 'Task not found');
  }
  const entry: ITimeLogEntry = {
    date: new Date(),
    hours,
    note,
    loggedBy: userId ? new Types.ObjectId(userId) : undefined,
    loggedByName: userName,
  };
  task.timeLog = [...(task.timeLog ?? []), entry];
  task.actualHours = task.timeLog.reduce((sum, entry) => sum + entry.hours, 0);
  await task.save();
  return task;
};

/**
 * Helper function to keep parent task progress synchronized with child checklist items.
 * Updates `subtasksCount` and calculates `completionPercentage` as (doneSubtasks / totalSubtasks) * 100.
 */
const recomputeCompletionFromSubtasks = async (taskId: string) => {
  const subtasks = await SeoTaskSubtask.find({ taskId });
  await SeoTask.findByIdAndUpdate(taskId, { subtasksCount: subtasks.length });
  if (subtasks.length === 0) return;
  const doneCount = subtasks.filter((s) => s.isDone).length;
  const completionPercentage = Math.round((doneCount / subtasks.length) * 100);
  await SeoTask.findByIdAndUpdate(taskId, { completionPercentage });
};

/**
 * Adds a new checklist subtask and triggers completion percentage recalculation.
 */
const addSubtask = async (taskId: string, title: string, order: number) => {
  const subtask = await SeoTaskSubtask.create({ taskId, title, order });
  await recomputeCompletionFromSubtasks(taskId);
  return subtask;
};


/**
 * Updates subtask status or title, then recalculates the parent task's completion percentage.
 */
const updateSubtask = async (
  taskId: string,
  subtaskId: string,
  payload: { title?: string; isDone?: boolean }
) => {
  const subtask = await SeoTaskSubtask.findOneAndUpdate(
    { _id: subtaskId, taskId },
    payload,
    { new: true }
  );
  await recomputeCompletionFromSubtasks(taskId);
  return subtask;
};

/**
 * Removes a checklist subtask and triggers progress recalculation.
 */
const deleteSubtask = async (taskId: string, subtaskId: string) => {
  await SeoTaskSubtask.findOneAndDelete({ _id: subtaskId, taskId });
  await recomputeCompletionFromSubtasks(taskId);
};

type TImportRow = {
  phaseNumber: number;
  taskNumber?: number;
  title: string;
  requirementToExecute?: string;
  toolNeeded?: string;
  ownerRole?: string;
  deliverable?: string;
  priority?: string;
  status?: string;
  labels?: string[];
  notes?: string;
  dueDate?: string;
};

/**
 * Dry-runs an external task roster against the database without writing changes.
 *
 * Matching Strategy:
 * 1. Natural Key match: Checks if `phaseNumber-taskNumber` exists. If so, flags as `toUpdate`.
 * 2. Normalized Title match: Strips punctuation and spaces to detect near-duplicate titles,
 *    categorizing them into `duplicates` with explanatory reasoning.
 * 3. Fresh tasks: Rows without matches are staged in `toCreate`.
 */
const importPreview = async (rows: TImportRow[]) => {
  const allTasks = await SeoTask.find().select(
    'phaseNumber taskNumber title'
  );
  const byNaturalKey = new Map(
    allTasks.map((t) => [`${t.phaseNumber}-${t.taskNumber}`, t])
  );
  const byNormalizedTitle = new Map(
    allTasks.map((t) => [normalizeTitle(t.title), t])
  );

  const toCreate: TImportRow[] = [];
  const toUpdate: Array<{ row: TImportRow; existingId: string }> = [];
  const duplicates: Array<{ row: TImportRow; matchedId: string; reason: string }> = [];

  rows.forEach((row) => {
    const naturalKey = row.taskNumber !== undefined ? `${row.phaseNumber}-${row.taskNumber}` : undefined;
    const naturalMatch = naturalKey ? byNaturalKey.get(naturalKey) : undefined;
    if (naturalMatch) {
      toUpdate.push({ row, existingId: String(naturalMatch._id) });
      return;
    }
    const titleMatch = byNormalizedTitle.get(normalizeTitle(row.title));
    if (titleMatch) {
      duplicates.push({
        row,
        matchedId: String(titleMatch._id),
        reason: `Near-identical title to Phase ${titleMatch.phaseNumber} Task ${titleMatch.taskNumber}`,
      });
      return;
    }
    toCreate.push(row);
  });

  return { toCreate, toUpdate, duplicates };
};

/**
 * Persists preview-approved tasks into the database.
 * Updates matching task records or creates new tasks with fallback default values.
 */
const importCommit = async (
  rows: Array<{ row: TImportRow; action: 'create' | 'update'; existingId?: string }>,
  userId?: string
) => {
  let created = 0;
  let updated = 0;

  for (const entry of rows) {
    if (entry.action === 'update' && entry.existingId) {
      await SeoTask.findByIdAndUpdate(entry.existingId, {
        title: entry.row.title,
        ...(entry.row.requirementToExecute && { requirementToExecute: entry.row.requirementToExecute }),
        ...(entry.row.toolNeeded && { toolNeeded: entry.row.toolNeeded }),
        ...(entry.row.ownerRole && { ownerRole: entry.row.ownerRole }),
        ...(entry.row.deliverable && { deliverable: entry.row.deliverable }),
        ...(entry.row.priority && { priority: entry.row.priority }),
        ...(entry.row.status && { status: entry.row.status }),
        updatedBy: userId,
      });
      updated += 1;
    } else {
      await SeoTask.create({
        phaseNumber: entry.row.phaseNumber,
        taskNumber: entry.row.taskNumber,
        title: entry.row.title,
        requirementToExecute: entry.row.requirementToExecute || 'Not specified',
        toolNeeded: entry.row.toolNeeded || 'Not specified',
        ownerRole: entry.row.ownerRole || 'Unassigned',
        deliverable: entry.row.deliverable || 'Not specified',
        priority: entry.row.priority || 'Medium',
        status: entry.row.status || 'NotStarted',
        createdBy: userId,
      });
      created += 1;
    }
  }

  return { created, updated };
};


export const SeoTaskService = {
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

export type { TBulkAction, TImportRow };
