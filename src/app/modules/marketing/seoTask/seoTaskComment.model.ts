import { Schema, model } from 'mongoose';
import { ISeoTaskComment } from './seoTask.interface';

/**
 * Mongoose Schema for SEO Task Comments (`SeoTaskComment`).
 *
 * Why this schema exists:
 * Enables granular discussion, progress sharing, and QA remarks on specific SEO tasks.
 * Comments are stored in a dedicated collection to keep the primary task documents lightweight
 * while supporting indexed pagination for tasks with extensive communication history.
 */
const seoTaskCommentSchema = new Schema<ISeoTaskComment>(
  {
    // Associated task identifier with index for rapid thread retrieval
    taskId: { type: Schema.Types.ObjectId, ref: 'SeoTask', required: true, index: true },
    // User who wrote the comment
    authorId: { type: Schema.Types.ObjectId, ref: 'User' },
    // Cached author name to avoid redundant joins in collaborative views
    authorName: { type: String, required: true, trim: true },
    // Actual comment markdown or text content
    body: { type: String, required: true, trim: true },
    // Optional timestamp marking when an author modified their comment
    editedAt: { type: Date },
  },
  {
    // Tracks comment publication time; comment mutations record an explicit editedAt timestamp
    timestamps: { createdAt: true, updatedAt: false },
  }
);

export const SeoTaskComment = model<ISeoTaskComment>('SeoTaskComment', seoTaskCommentSchema);

