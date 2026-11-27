import { z } from 'zod';

// Validates required blog post creation fields (title, category, author, content) and length limits
const createBlogValidationSchema = z.object({
  body: z.object({
    title: z.string({ required_error: 'Title is required' }).min(1, 'Title cannot be empty').max(200, 'Title too long'),
    slug: z.string().optional(),
    category: z.string({ required_error: 'Category is required' }).min(1, 'Category cannot be empty'),
    author: z.string({ required_error: 'Author is required' }).min(1, 'Author cannot be empty'),
    status: z.enum(['draft', 'published']).optional(),
    excerpt: z.string().max(500, 'Excerpt too long').optional(),
    content: z.string({ required_error: 'Content is required' }).min(1, 'Content cannot be empty'),
    featuredImage: z.string().url('Invalid image URL').optional().or(z.literal('')),
    tags: z.array(z.string()).optional(),
  }),
});

// Validates optional blog post update fields while enforcing string length and URL format constraints
const updateBlogValidationSchema = z.object({
  body: z.object({
    title: z.string().min(1, 'Title cannot be empty').max(200, 'Title too long').optional(),
    slug: z.string().optional(),
    category: z.string().min(1, 'Category cannot be empty').optional(),
    author: z.string().min(1, 'Author cannot be empty').optional(),
    status: z.enum(['draft', 'published']).optional(),
    excerpt: z.string().max(500, 'Excerpt too long').optional(),
    content: z.string().min(1, 'Content cannot be empty').optional(),
    featuredImage: z.string().url('Invalid image URL').optional().or(z.literal('')),
    tags: z.array(z.string()).optional(),
  }),
});

export const BlogValidation = {
  createBlogValidationSchema,
  updateBlogValidationSchema,
};
