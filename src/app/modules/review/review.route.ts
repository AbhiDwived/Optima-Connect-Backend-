import express from 'express';
import { ReviewController } from "./review.controller";
import authenticate from "../../middlewares/authenticate";
import validateRequest from "../../middlewares/validateRequest";
import { ReviewValidation } from "./review.validation";

const router = express.Router();

/**
 * Route: POST /api/v1/review/create
 * Description: Submits a new customer review for a specified product with numeric star rating,
 *              textual feedback, and optional photo/video attachments.
 * Access / Role: Authenticated user (buyer).
 * Middleware: authenticate, validateRequest(createReviewValidationSchema)
 */
router.post('/create', authenticate, validateRequest(ReviewValidation.createReviewValidationSchema), ReviewController.createReview);  

/**
 * Route: GET /api/v1/review/all
 * Description: Retrieves paginated platform-wide reviews sorted by rating (descending).
 *              Used for testimonial carousels, home page highlights, and social proof sections.
 * Access / Role: Public / Unauthenticated.
 */
router.get('/all', ReviewController.getAllReviewsFromDb);

/**
 * Route: GET /api/v1/review/:productId
 * Description: Retrieves all reviews, ratings, likes, and reply threads for a specific product.
 *              Used by product detail pages (PDP) to show buyer feedback.
 * Access / Role: Public / Unauthenticated.
 */
router.get('/:productId', ReviewController.getReviewsByProductId);  

/**
 * Route: POST /api/v1/review/like/:reviewId
 * Description: Toggles the caller's helpfulness vote (like) on a review.
 *              If already liked, clicking removes the like; otherwise, it adds the like.
 * Access / Role: Authenticated user.
 * Middleware: authenticate
 */
router.post('/like/:reviewId', authenticate, ReviewController.likeReview);  

/**
 * Route: POST /api/v1/review/reply/:reviewId
 * Description: Appends a reply comment to a review thread (e.g. seller answering questions
 *              or thanking a buyer, or customer support providing troubleshooting tips).
 * Access / Role: Authenticated user (buyer, seller, admin).
 * Middleware: authenticate, validateRequest(replyToReviewValidationSchema)
 */
router.post('/reply/:reviewId', authenticate, validateRequest(ReviewValidation.replyToReviewValidationSchema), ReviewController.replyToReview);  

/**
 * Route: PUT /api/v1/review/edit/:reviewId
 * Description: Updates the written comment text of an existing review.
 *              Ownership guard in service restricts edits strictly to the original review author.
 * Access / Role: Authenticated user (author only).
 * Middleware: authenticate, validateRequest(editReviewValidationSchema)
 */
router.put('/edit/:reviewId', authenticate, validateRequest(ReviewValidation.editReviewValidationSchema), ReviewController.editReview);  

/**
 * Route: DELETE /api/v1/review/delete/:reviewId
 * Description: Deletes a review document from the database.
 *              Ownership guard ensures only the original author can delete their review.
 * Access / Role: Authenticated user (author only).
 * Middleware: authenticate
 */
router.delete('/delete/:reviewId', authenticate, ReviewController.deleteReview);  

/**
 * Route: DELETE /api/v1/review/delete-reply/:reviewId/:replyId
 * Description: Deletes a specific reply from a review's discussion thread.
 *              Ownership check ensures only the author of the reply can delete it.
 * Access / Role: Authenticated user (reply author only).
 * Middleware: authenticate
 */
router.delete('/delete-reply/:reviewId/:replyId', authenticate, ReviewController.deleteReply);  

export const ReviewRoutes = router;

