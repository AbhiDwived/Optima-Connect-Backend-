import { Schema, model } from 'mongoose';
import slugify from 'slugify';
import { IBlog } from './blog.interface';

// Mongoose schema for marketplace blog articles and guides
const blogSchema = new Schema<IBlog>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    category: { type: String, required: true, trim: true },
    author: { type: String, required: true, trim: true },
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },
    excerpt: { type: String, trim: true },
    content: { type: String, required: true },
    featuredImage: { type: String },
    tags: { type: [String], default: [] },
    faqList: [
      {
        question: { type: String, required: true },
        answer: { type: String, required: true },
      },
    ],
    views: { type: Number, default: 0 },
    publishedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// Auto-generates a clean URL slug from the title before validation if not explicitly provided
blogSchema.pre('validate', function (next) {
  if (this.title && !this.slug) {
    this.slug = slugify(this.title, { lower: true, remove: /[^\w\s-]/g }).slice(0, 80);
  }
  next();
});

// Sets publishedAt timestamp when a blog post status changes to 'published' for the first time
blogSchema.pre('save', function (next) {
  if (this.isModified('status') && this.status === 'published' && !this.publishedAt) {
    this.publishedAt = new Date();
  }
  next();
});

// Compound index for public blog feed: queries published articles sorted by publication date
blogSchema.index({ status: 1, publishedAt: -1 });

// Index for category-based article queries
blogSchema.index({ category: 1, createdAt: -1 });

// Compound index for category-specific published articles sorted by publication date
blogSchema.index({ status: 1, category: 1, publishedAt: -1 });

export const Blog = model<IBlog>('Blog', blogSchema);
