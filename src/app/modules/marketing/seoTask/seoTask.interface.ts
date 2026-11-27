import { Types } from 'mongoose';

/** Allowed lifecycle states for an SEO task */
export type TSeoTaskStatus = 'NotStarted' | 'InProgress' | 'Blocked' | 'Done';

/** Urgency and strategic importance levels */
export type TSeoTaskPriority = 'Critical' | 'High' | 'Medium' | 'Low';

/** Trackable fields for granular audit and change logging */
export type TSeoTaskChangeField =
  | 'status'
  | 'priority'
  | 'dependsOnTaskIds'
  | 'blockedByTaskIds'
  | 'relatedTaskIds';

/**
 * Work effort logging entry.
 * Allows team members to record spent hours and progress notes against an SEO task.
 */
export interface ITimeLogEntry {
  date: Date;
  hours: number;
  note?: string;
  loggedBy?: Types.ObjectId;
  loggedByName?: string;
}

/**
 * Core interface for an SEO Task (`ISeoTask`).
 *
 * Why this structure exists:
 * Managing enterprise organic search operations requires tracking technical prerequisites,
 * required tooling, cross-functional ownership (devs, copywriters, SEO specialists),
 * effort estimations, financial costs, agile sprints/epics, and directional dependencies
 * across hundreds of action items.
 */
export interface ISeoTask {
  _id?: string;
  // Associated roadmap phase (references number in SeoPhase)
  phaseNumber: number;
  // Specific task sequence number within the phase or overall roadmap
  taskNumber: number;
  // Concise title of the SEO initiative
  title: string;
  // Detailed technical or operational requirements needed prior to execution
  requirementToExecute: string;
  // Software, API, or service required (e.g., Google Search Console, Ahrefs, Screaming Frog)
  toolNeeded: string;
  // Assigned stakeholder role responsible for driving the task (e.g., 'Backend Engineer', 'SEO Lead')
  ownerRole: string;
  // Current progress state of the task
  status: TSeoTaskStatus;
  // Priority level
  priority: TSeoTaskPriority;
  // Numeric progress marker (0 - 100)
  completionPercentage: number;
  // Tangible output produced upon task completion (e.g., 'XML Sitemap URL', 'Schema JSON-LD')
  deliverable: string;
  // Target deadline
  dueDate?: Date;
  // Timestamp when the task transitioned to 'Done'
  completedAt?: Date;
  // Ongoing observations, links, or context
  notes?: string;
  // Estimated hours required for planning and capacity allocation
  estimatedHours?: number;
  // Actual accumulated hours logged by team members
  actualHours?: number;
  // Historical log of time entries logged against this task
  timeLog?: ITimeLogEntry[];
  // Estimated financial budget (e.g., freelance copywriter or tool license cost)
  estimatedCost?: number;
  // Actual financial spend incurred
  actualCost?: number;
  // Agile sprint designation (e.g., 'Sprint 24')
  sprint?: string;
  // High-level thematic epic (e.g., 'Core Web Vitals Revamp')
  epic?: string;
  // Broader strategic business milestone
  milestone?: string;
  // Categorization tags for quick filtering
  labels: string[];
  // Tasks that must be completed BEFORE this task can begin (blocking dependencies)
  dependsOnTaskIds: Types.ObjectId[];
  // Tasks currently holding back progress on this task
  blockedByTaskIds: Types.ObjectId[];
  // Contextually linked tasks that share scope or goals
  relatedTaskIds: Types.ObjectId[];
  // Cached count of user comments for high-performance dashboard rendering
  commentsCount: number;
  // Cached count of subtasks for high-performance progress calculations
  subtasksCount: number;
  // User who created the task
  createdBy?: Types.ObjectId;
  // User who last modified the task
  updatedBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Collaboration comment interface for an SEO task.
 * Allows team members to discuss implementation details, blockers, and QA feedback.
 */
export interface ISeoTaskComment {
  _id?: string;
  taskId: Types.ObjectId;
  authorId?: Types.ObjectId;
  authorName: string;
  body: string;
  createdAt?: Date;
  editedAt?: Date;
}

/**
 * Granular checklist / subtask item under an SEO task.
 * Breaks down complex technical initiatives into verifiable micro-steps.
 */
export interface ISeoTaskSubtask {
  _id?: string;
  taskId: Types.ObjectId;
  title: string;
  isDone: boolean;
  order: number;
}

/**
 * Audit log entry recording critical attribute mutations on an SEO task.
 * Preserves accountability for changes in status, priority, and task dependencies.
 */
export interface ISeoTaskChangeLog {
  _id?: string;
  taskId: Types.ObjectId;
  field: TSeoTaskChangeField;
  previousValue?: unknown;
  newValue?: unknown;
  changedBy?: Types.ObjectId;
  changedByName?: string;
  note?: string;
  createdAt?: Date;
}

