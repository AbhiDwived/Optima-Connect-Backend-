import { Schema, model } from 'mongoose';
import { ISeoTask } from './seoTask.interface';

/**
 * Sub-schema for individual time logging records.
 * Tracks operational effort expended by team members on this specific SEO task.
 */
const timeLogEntrySchema = new Schema(
  {
    date: { type: Date, required: true, default: Date.now },
    hours: { type: Number, required: true },
    note: { type: String },
    loggedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    loggedByName: { type: String },
  },
  { _id: false } // Avoid generating unnecessary ObjectIds for embedded time log rows
);

/**
 * Mongoose Schema definition for enterprise SEO Tasks (`SeoTask`).
 *
 * Why this schema exists:
 * Powers the central execution engine of the organic search marketing department.
 * Manages tactical deliverables, resource assignments, sprint cycles, dependencies,
 * effort tracking, and audit relationships across all defined SEO roadmap phases.
 */
const seoTaskSchema = new Schema<ISeoTask>(
  {
    // Phase to which this task belongs (e.g., Phase 1, Phase 2)
    phaseNumber: { type: Number, required: true },
    // Sequential task index within the phase
    taskNumber: { type: Number, required: true },
    // Short, descriptive title of the action item
    title: { type: String, required: true, trim: true },
    // Prerequisites, architectural instructions, or steps to fulfill the task
    requirementToExecute: { type: String, required: true },
    // Software tool, CLI, or service needed for execution (e.g., Lighthouse, Semrush)
    toolNeeded: { type: String, required: true },
    // Internal team role responsible for executing the task
    ownerRole: { type: String, required: true, trim: true },
    // Task status state machine
    status: {
      type: String,
      enum: ['NotStarted', 'InProgress', 'Blocked', 'Done'],
      default: 'NotStarted',
    },
    // Priority classification for scheduling and triaging
    priority: {
      type: String,
      enum: ['Critical', 'High', 'Medium', 'Low'],
      default: 'Medium',
    },
    // Percentage completed (0-100)
    completionPercentage: { type: Number, default: 0, min: 0, max: 100 },
    // Tangible artifact or outcome expected upon closure
    deliverable: { type: String, required: true },
    // Target completion deadline
    dueDate: { type: Date },
    // Verified timestamp of completion
    completedAt: { type: Date },
    // General operational context or developer scratchpad
    notes: { type: String, trim: true },
    // Projected work effort (in hours)
    estimatedHours: { type: Number },
    // Aggregated real work effort spent
    actualHours: { type: Number },
    // Granular time records logged against this task
    timeLog: { type: [timeLogEntrySchema], default: [] },
    // Budgeted financial resources
    estimatedCost: { type: Number },
    // Incurred financial expenses
    actualCost: { type: Number },
    // Agile sprint identifier
    sprint: { type: String, trim: true },
    // Overarching product/marketing initiative epic
    epic: { type: String, trim: true },
    // Key business milestone designation
    milestone: { type: String, trim: true },
    // Categorization and tagging system
    labels: { type: [String], default: [] },
    // Tasks that must be finished before this task can start
    dependsOnTaskIds: { type: [Schema.Types.ObjectId], ref: 'SeoTask', default: [] },
    // Tasks that are actively preventing progress
    blockedByTaskIds: { type: [Schema.Types.ObjectId], ref: 'SeoTask', default: [] },
    // Cross-linked tasks with shared technical context
    relatedTaskIds: { type: [Schema.Types.ObjectId], ref: 'SeoTask', default: [] },
    // Cached counter of task comments for optimized feed loading
    commentsCount: { type: Number, default: 0 },
    // Cached counter of subtasks
    subtasksCount: { type: Number, default: 0 },
    // Operator attribution fields
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true, // Automatically track record creation and updates
  }
);

/**
 * Compound Unique Index:
 * Guarantees that every task within a phase has a unique task number,
 * eliminating accidental duplicate tasks when re-running or synchronizing roadmap seed data.
 */
seoTaskSchema.index({ phaseNumber: 1, taskNumber: 1 }, { unique: true });

/**
 * Pre-Save Lifecycle Middleware:
 * Automatically keeps `completedAt` timestamp and `completionPercentage` in sync with `status`.
 * - If status transitions to 'Done', records completion timestamp and locks completion to 100%.
 * - If status is reopened from 'Done' to any active state, clears the completion timestamp.
 */
seoTaskSchema.pre('save', function (next) {
  if (this.isModified('status')) {
    if (this.status === 'Done' && !this.completedAt) {
      this.completedAt = new Date();
      this.completionPercentage = 100;
    }
    if (this.status !== 'Done') {
      this.completedAt = undefined;
    }
  }
  next();
});

export const SeoTask = model<ISeoTask>('SeoTask', seoTaskSchema);

