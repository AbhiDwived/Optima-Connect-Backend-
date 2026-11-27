import { SeoPhase } from '../seoPhase/seoPhase.model';
import { SeoTask } from '../seoTask/seoTask.model';
import { SeoTaskChangeLog } from '../seoTask/seoTaskChangeLog.model';

/**
 * Compiles a comprehensive SEO operational overview across all planned phases:
 * 1. Fetches all roadmap phases and tasks in parallel.
 * 2. Computes overall completion percentage, overdue tasks, and active blockers.
 * 3. Builds a per-phase progress scorecard (tasks by status: NotStarted, InProgress, Blocked, Done).
 * 4. Extracts immediate bottlenecks (all blocked and past-due tasks) for triage.
 * 5. Evaluates Phase 0 ("Critical Fixes") readiness to ensure technical foundations are met.
 * 6. Fetches the latest 10 task audit change logs with user attributions.
 */
const getOverview = async () => {
  const [phases, tasks] = await Promise.all([
    SeoPhase.find().sort({ number: 1 }),
    SeoTask.find().sort({ phaseNumber: 1, taskNumber: 1 }),
  ]);

  const totalTasks = tasks.length;
  const doneCount = tasks.filter((t) => t.status === 'Done').length;
  const blockedCount = tasks.filter((t) => t.status === 'Blocked').length;
  const now = new Date();
  const overdueTasks = tasks.filter(
    (t) => t.dueDate && new Date(t.dueDate) < now && t.status !== 'Done'
  );

  const kpis = {
    totalTasks,
    tasksCompletedPercent: totalTasks ? Math.round((doneCount / totalTasks) * 100) : 0,
    overdueCount: overdueTasks.length,
    blockedCount,
  };

  const phaseProgress = phases.map((phase) => {
    const phaseTasks = tasks.filter((t) => t.phaseNumber === phase.number);
    return {
      phaseNumber: phase.number,
      name: phase.name,
      timingLabel: phase.timingLabel,
      total: phaseTasks.length,
      notStarted: phaseTasks.filter((t) => t.status === 'NotStarted').length,
      inProgress: phaseTasks.filter((t) => t.status === 'InProgress').length,
      blocked: phaseTasks.filter((t) => t.status === 'Blocked').length,
      done: phaseTasks.filter((t) => t.status === 'Done').length,
    };
  });

  const overdueAndBlocked = tasks
    .filter((t) => t.status === 'Blocked' || overdueTasks.includes(t))
    .map((t) => ({
      _id: t._id,
      phaseNumber: t.phaseNumber,
      taskNumber: t.taskNumber,
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
    }))
    .sort((a, b) => a.phaseNumber - b.phaseNumber || a.taskNumber - b.taskNumber);

  const phase0Tasks = tasks.filter((t) => t.phaseNumber === 0);
  const criticalFixes = {
    tasks: phase0Tasks.map((t) => ({
      _id: t._id,
      taskNumber: t.taskNumber,
      title: t.title,
      status: t.status,
    })),
    doneCount: phase0Tasks.filter((t) => t.status === 'Done').length,
    total: phase0Tasks.length,
    allDone: phase0Tasks.length > 0 && phase0Tasks.every((t) => t.status === 'Done'),
  };

  const recentChangeLog = await SeoTaskChangeLog.find()
    .sort({ createdAt: -1 })
    .limit(10)
    .populate('taskId', 'phaseNumber taskNumber title');

  const recentActivity = recentChangeLog.map((entry) => ({
    _id: entry._id,
    field: entry.field,
    previousValue: entry.previousValue,
    newValue: entry.newValue,
    changedByName: entry.changedByName,
    createdAt: entry.createdAt,
    task: entry.taskId,
  }));

  return { kpis, phaseProgress, overdueAndBlocked, criticalFixes, recentActivity };
};

export const OverviewService = {
  getOverview,
};
