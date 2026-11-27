import { z } from 'zod';

/**
 * Zod validation schema for creating a new content planning item.
 * Requires title and content type ('blog', 'buyingGuide', 'faq', 'comparison').
 * Supports optional parameters such as targetKeyword, editorialStatus, wordCount,
 * and createLinkedPost flag (which automatically instantiates a linked Blog post).
 */
const createItemValidationSchema = z.object({
  body: z.object({
    title: z.string({ required_error: 'Title is required' }).min(1),
    type: z.enum(['blog', 'buyingGuide', 'faq', 'comparison']),
    targetKeyword: z.string().optional(),
    editorialStatus: z.enum(['draft', 'review', 'approved', 'published', 'archived']).optional(),
    blogPostId: z.string().optional(),
    ownerLabel: z.string().optional(),
    reviewerLabel: z.string().optional(),
    wordCount: z.number().optional(),
    reviewDueDate: z.string().optional(),
    isNicheAligned: z.boolean().optional(),
    createLinkedPost: z.boolean().optional(),
  }),
});

export const ContentItemValidation = {
  createItemValidationSchema,
};

