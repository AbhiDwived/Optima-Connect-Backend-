import { z } from 'zod';

/**
 * createReviewValidationSchema: Zod validation schema for submitting a new product review.
 * Enforces non-empty product ID reference, numerical star rating within 1 to 5,
 * mandatory non-empty feedback comment, and optional reviewer name and media attachments.
 */
const createReviewValidationSchema = z.object({
  body: z.object({
    productId: z.string().min(1, 'productId is required'),
    rating: z.number({ invalid_type_error: 'rating must be a number' }).min(1, 'Rating must be at least 1').max(5, 'Rating cannot exceed 5'),
    comment: z.string().min(1, 'comment is required'),
    userName: z.string().optional(),
    media: z.array(z.string()).optional(),
  }),
});

/**
 * replyToReviewValidationSchema: Zod validation schema for responding to an existing review.
 * Requires non-empty text content in the reply field and accepts an optional responder name.
 */
const replyToReviewValidationSchema = z.object({
  body: z.object({
    reply: z.string().min(1, 'reply is required'),
    userName: z.string().optional(),
  }),
});

/**
 * editReviewValidationSchema: Zod validation schema for modifying an existing review's comment.
 * Requires a non-empty replacement comment string.
 */
const editReviewValidationSchema = z.object({
  body: z.object({
    updatedComment: z.string().min(1, 'updatedComment is required'),
  }),
});

export const ReviewValidation = {
  createReviewValidationSchema,
  replyToReviewValidationSchema,
  editReviewValidationSchema,
};

