import { Schema, model } from 'mongoose';
import { IBacklink } from './backlink.interface';

/**
 * Mongoose schema definition for inbound backlinks.
 * Tracks referring domains, target landing pages, anchor text, and link health.
 */
const backlinkSchema = new Schema<IBacklink>(
  {
    referringDomain: { type: String, required: true, trim: true },
    targetUrl: { type: String, required: true, trim: true },
    anchorText: { type: String, trim: true },
    domainRating: { type: Number },
    checkedVia: { type: String, trim: true },
    checkedAt: { type: Date },
    firstSeen: { type: Date },
    lastSeen: { type: Date },
    status: { type: String, enum: ['live', 'lost', 'toxic', 'disavowed'], default: 'live' },
    linkType: { type: String, enum: ['dofollow', 'nofollow'], default: 'dofollow' },
    notes: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

/**
 * Index 1: Compound index on referringDomain and targetUrl
 * Enables high-speed deduplication checks when auditing links from the same domain to a given target page.
 */
backlinkSchema.index({ referringDomain: 1, targetUrl: 1 });

/**
 * Index 2: Index on status
 * Powers disavow file export queries ({ status: { $in: ['toxic', 'disavowed'] } }) and health dashboards.
 */
backlinkSchema.index({ status: 1 });

/**
 * Marketing Backlink Model
 * Mapped to collection 'MarketingBacklink'
 */
export const Backlink = model<IBacklink>('MarketingBacklink', backlinkSchema);

