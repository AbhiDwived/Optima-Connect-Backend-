import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { ReviewService } from './review.service';
import Product from '../product/product.model';
import Review from './review.model';

/**
 * Controller: ReviewController.createReview
 * Description: Handles submission of a new customer product review.
 * User Context:
 *  - `req.user._id`: ID of the authenticated user submitting the review.
 *  - `req.user.name` / `req.user.email`: Fallback identity used to populate reviewer display name.
 * Business Intent:
 *  - Creates the review record and immediately links its `_id` into the parent product's
 *    `reviews` array, keeping the product entity in sync for rapid aggregation.
 * Response: 201 Created with the new review document.
 */
const createReview = catchAsync(async (req: Request, res: Response) => {
	const { productId, rating, comment, userName, media } = req.body;
	const userId = req.user?._id;
	// Fallback resolution for display name to maintain reviewer credibility
	const resolvedUserName = userName || req.user?.name || req.user?.email?.split('@')[0] || 'Verified Buyer';

	const newReview = await Review.create({
		productId,
		userId,
		userName: resolvedUserName,
		rating: Number(rating) || 5,
		comment,
		likes: [],
		replies: [],
		media: Array.isArray(media) ? media : [],
	});

	// Push review reference into the product document
	await Product.updateOne(
		{ _id: productId },
		{ $push: { reviews: newReview._id } }
	);

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message: 'Review added successfully',
		data: newReview,
	});
});

/**
 * Controller: ReviewController.getAllReviewsFromDb
 * Description: Retrieves paginated reviews across the entire platform, ordered by rating (highest first).
 * Query Parameters:
 *  - `page`: Page number (default: 1).
 *  - `limit`: Number of reviews per page (default: 6).
 * Access: Public.
 * Business Intent: Powers homepage social proof sections, customer testimonial ribbons,
 *                  and site-wide trust building widgets.
 * Response: 200 OK with paginated review items, total count, and total page count.
 */
const getAllReviewsFromDb = catchAsync(async (req: Request, res: Response) => {
	const { page = 1, limit = 6 } = req.query;

	const pageNumber = Math.max(Number(page), 1); 
	const limitNumber = Math.max(Number(limit), 1); 

	try {
		const filter = { userName: { $not: /test\s*user|^test\b/i } };
		const reviews = await Review.find(filter)
			.sort({ rating: -1, createdAt: -1 })
			.skip((pageNumber - 1) * limitNumber)
			.limit(limitNumber);

		const totalReviews = await Review.countDocuments(filter);

		const totalPages = Math.ceil(totalReviews / limitNumber);

		return res.status(200).json({
			success: true,
			message: 'All reviews retrieved successfully',
			data: reviews,
			totalReviews,
			totalPages,
		});
	} catch  {
		return res.status(500).json({
			success: false,
			message: 'Server error while fetching reviews',
		});
	}
});

/**
 * Controller: ReviewController.getReviewsByProductId
 * Description: Retrieves all reviews, ratings, likes, and reply threads for a specific product.
 * URL Parameters:
 *  - `productId`: ID of the target product catalog item.
 * Access: Public.
 * Response: 200 OK with the array of review documents populated with author user names.
 */
const getReviewsByProductId = catchAsync(async (req: Request, res: Response) => {
	const { productId } = req.params;

	const reviews = await ReviewService.getReviewsByProductId(productId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Reviews retrieved successfully',
		data: reviews,
	});
});

/**
 * Controller: ReviewController.likeReview
 * Description: Toggles the caller's "like" (helpful vote) on a review.
 * User Context:
 *  - `req.user._id`: ID of the authenticated user clicking like.
 * URL Parameters:
 *  - `reviewId`: Target review ID to like or unlike.
 * Response: 200 OK with the updated review document showing modified likes array.
 */
const likeReview = catchAsync(async (req: Request, res: Response) => {
	const { reviewId } = req.params;
	const userId = req.user._id;

	const updatedReview = await ReviewService.likeReview(reviewId, userId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Review liked successfully',
		data: updatedReview,
	});
});

/**
 * Controller: ReviewController.replyToReview
 * Description: Appends a reply to an existing customer review thread.
 * User Context:
 *  - `req.user._id`: Authenticated user creating the reply.
 * URL Parameters:
 *  - `reviewId`: Target review ID.
 * Body:
 *  - `reply`: Comment text.
 *  - `userName`: Optional display name for the responder.
 * Response: 200 OK with updated review document including the new reply.
 */
const replyToReview = catchAsync(async (req: Request, res: Response) => {
	const { reviewId } = req.params;
	const userId = req.user._id;
	const { reply, userName } = req.body; 

	const updatedReview = await ReviewService.replyToReview(reviewId, userId, reply, userName);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Reply added successfully',
		data: updatedReview,
	});
});

/**
 * Controller: ReviewController.editReview
 * Description: Updates the written comment text of an existing review.
 * User Context:
 *  - `req.user._id`: Authenticated user requesting the update (must match review author).
 * URL Parameters:
 *  - `reviewId`: Target review ID.
 * Body:
 *  - `updatedComment`: New feedback text.
 * Response: 200 OK with the modified review document.
 */
const editReview = catchAsync(async (req: Request, res: Response) => {
	const { reviewId } = req.params;
	const userId = req.user._id;
	const { updatedComment } = req.body;

	const updatedReview = await ReviewService.editReview(reviewId, userId, updatedComment);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Review updated successfully',
		data: updatedReview,
	});
});

/**
 * Controller: ReviewController.deleteReview
 * Description: Deletes a review from the database.
 * User Context:
 *  - `req.user._id`: Authenticated user requesting deletion (must match review author).
 * URL Parameters:
 *  - `reviewId`: Review ID to delete.
 * Response: 200 OK with confirmation.
 */
const deleteReview = catchAsync(async (req: Request, res: Response) => {
	const { reviewId } = req.params;
	const userId = req.user._id;

	const deletedReview = await ReviewService.deleteReview(reviewId, userId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Review deleted successfully',
		data: deletedReview,
	});
});

/**
 * Controller: ReviewController.deleteReply
 * Description: Removes a specific reply from a review's discussion thread.
 * User Context:
 *  - `req.user._id`: Authenticated user requesting deletion (must match reply author).
 * URL Parameters:
 *  - `reviewId`: ID of the parent review.
 *  - `replyId`: ID of the specific reply to delete.
 * Response: 200 OK with the updated review document.
 */
const deleteReply = catchAsync(async (req: Request, res: Response) => {
	const { reviewId, replyId } = req.params;
	const userId = req.user?._id;

	if (!userId) {
		throw new Error("User ID not found in request");
	}

	const updatedReview = await ReviewService.deleteReply(reviewId, replyId, userId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Reply deleted successfully',
		data: updatedReview,
	});
});

export const ReviewController = {
	createReview,
	getAllReviewsFromDb,
	getReviewsByProductId,
	likeReview,
	replyToReview,
	editReview,
	deleteReview,
	deleteReply
};

