import { Schema, model } from 'mongoose';
import { ISeoTaskSubtask } from './seoTask.interface';

/**
 * Mongoose Schema for SEO Task Subtasks (`SeoTaskSubtask`).
 *
 * Why this schema exists:
 * Complex technical tasks (e.g. Setting up hreflang tags across 50 international landing pages)
 * require breaking work down into concrete checklists. Storing subtasks allows developers
 * and content editors to check off items iteratively, automatically recomputing the parent
 * task's completion percentage.
 */
const seoTaskSubtaskSchema = new Schema<ISeoTaskSubtask>({
  // Parent SEO task link
  taskId: { type: Schema.Types.ObjectId, ref: 'SeoTask', required: true, index: true },
  // Brief checklist action item
  title: { type: String, required: true, trim: true },
  // Completion status of this individual checklist item
  isDone: { type: Boolean, default: false },
  // Display sort order within the checklist UI
  order: { type: Number, default: 0 },
});

export const SeoTaskSubtask = model<ISeoTaskSubtask>('SeoTaskSubtask', seoTaskSubtaskSchema);

