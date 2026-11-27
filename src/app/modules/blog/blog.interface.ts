import { Types } from 'mongoose';

// Publication state of a blog post
export type TBlogStatus = 'draft' | 'published';

// Represents an editorial or technical article on the Optima Connect blog
export interface IBlog {
  _id?: string;
  title: string;
  slug: string;
  category: string;
  author: string;
  status: TBlogStatus;
  excerpt?: string;
  content: string;
  featuredImage?: string;
  tags?: string[];
  faqList?: Array<{ question: string; answer: string }>;
  // View counter incremented when visitors read the article
  views: number;
  publishedAt?: Date;
  // Admin user who authored the post
  createdBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}
