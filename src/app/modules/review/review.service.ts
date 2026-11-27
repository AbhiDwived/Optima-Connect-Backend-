import { Types } from 'mongoose';
import Review from './review.model';
import Product from '../product/product.model';
import { TReview } from './review.interface';
import { emailShell, kvTable } from '../../utils/emailLayout';
import { NotificationDispatcher } from '../../notifications/notificationService';
import logger from '../../utils/logger';

/**
 * Service: createReview
 * Description: Persists a new customer review, links it to the parent product,
 *              and notifies the product's seller via transactional email.
 * Business Logic:
 *  1. Instantiates and saves the new Review document.
 *  2. Finds the target product catalog item.
 *  3. Appends the new review's `_id` to `product.reviews` array for quick reference.
 *  4. If the product has an associated seller email (`product.sellerEmail`), asynchronously
 *     dispatches an alert email (`product.new-review`) containing product name, reviewer name,
 *     star rating, and comment preview.
 *  5. Gracefully catches notification dispatch errors to avoid failing the customer's review submission.
 */
const createReview = async (reviewData: TReview) => {
	const newReview = new Review(reviewData);
	await newReview.save();

	const product = await Product.findById(reviewData.productId);
	if (product) {
		// Ensure reviews array is initialized before pushing
		if (!product.reviews) {
			product.reviews = [];
		}
		product.reviews.push(newReview._id); 

		// Recalculate aggregate ratings so product schema and catalog pages always have fresh, valid numbers
		const allReviews = await Review.find({ productId: reviewData.productId });
		const totalReviews = allReviews.length;
		const avgRating = totalReviews > 0
			? allReviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / totalReviews
			: 0;
		product.totalReviews = totalReviews;
		product.rating = Math.round(avgRating * 10) / 10;
		await product.save();

		// Notify seller asynchronously so they can promptly review feedback or address concerns
		if (product.sellerEmail) {
			NotificationDispatcher.notifyEmail({
				event: 'product.new-review',
				to: product.sellerEmail,
				subject: 'New Review on Your Product',
				html: emailShell(
					`
						${kvTable([
							['Product', product.name],
							['Reviewer', reviewData.userName],
							['Rating', `${reviewData.rating} / 5`],
						])}
						${reviewData.comment ? `<p style="margin:16px 0 0;">"${reviewData.comment}"</p>` : ''}
					`,
					{ eyebrow: 'Reviews', title: 'New review on your product' }
				),
			}).catch((err) => logger.error('New review email failed:', err?.message));
		}
	}

	return newReview;
};

/**
 * Service: getAllReviews
 * Description: Retrieves paginated reviews across the entire platform with user profile population.
 * Parameters:
 *  - `page`: Page index (1-based).
 *  - `limit`: Number of reviews per page.
 * Returns: Object containing current page reviews, total document count, and total page count.
 */
const getAllReviews = async (page: number, limit: number) => {
	const skip = (page - 1) * limit;  

	const totalReviews = await Review.countDocuments();

	const reviews = await Review.find()
		.skip(skip)                    
		.limit(limit)                  
		.populate('userId', 'name');    

	const totalPages = Math.ceil(totalReviews / limit);

	return {
		reviews,         // Reviews for the current page
		totalReviews,    // Total number of reviews in the database
		totalPages,      // Total number of pages
	};
};

/**
 * Service: getReviewsByProductId
 * Description: Retrieves all customer reviews, ratings, and replies for a specific product ID.
 * Validation: Verifies that the provided product ID string is a valid MongoDB ObjectId.
 * Returns: Array of review documents with author names populated from the User model.
 */
const getReviewsByProductId = async (productId: string) => {
	if (!Types.ObjectId.isValid(productId)) {
		throw new Error("Invalid product ID");
	}

	const productObjectId = new Types.ObjectId(productId);

	return await Review.find({ productId: productObjectId }).populate('userId', 'name');
};

/**
 * Service: likeReview
 * Description: Toggles the caller's "like" (helpful vote) on a review document.
 * Logic:
 *  - If the user's ObjectId already exists in the `likes` array, it is removed (unlike).
 *  - If not present, the user's ObjectId is appended to `likes` (like).
 * Returns: The updated Review document with the modified likes array.
 */
const likeReview = async (reviewId: string, userId: string) => {
	if (!Types.ObjectId.isValid(reviewId) || !Types.ObjectId.isValid(userId)) {
		throw new Error("Invalid review or user ID");
	}

	const reviewObjectId = new Types.ObjectId(reviewId);
	const userObjectId = new Types.ObjectId(userId);

	const review = await Review.findById(reviewObjectId);

	if (!review) {
		throw new Error("Review not found");
	}

	const alreadyLiked = review.likes.includes(userObjectId);

	if (alreadyLiked) {
		// Unlike: remove user ID from likes array
		review.likes = review.likes.filter((like) => like.toString() !== userObjectId.toString());
	} else {
		// Like: add user ID to likes array
		review.likes.push(userObjectId);
	}

	await review.save();
	return review; 
};

/**
 * Service: replyToReview
 * Description: Appends a reply comment to a review's discussion thread.
 * Parameters:
 *  - `reviewId`: ID of the target review.
 *  - `userId`: Author of the reply (seller, customer, or admin).
 *  - `reply`: Comment content.
 *  - `userName`: Display name of the responder.
 * Returns: The updated Review document containing the new reply subdocument.
 */
const replyToReview = async (reviewId: string, userId: string, reply: string, userName: string) => {
	if (!Types.ObjectId.isValid(reviewId) || !Types.ObjectId.isValid(userId)) {
		throw new Error("Invalid review or user ID");
	}

	const reviewObjectId = new Types.ObjectId(reviewId);
	const userObjectId = new Types.ObjectId(userId);

	const review = await Review.findById(reviewObjectId);

	if (!review) {
		throw new Error("Review not found");
	}

	review.replies.push({
		userId: userObjectId,
		userName,
		comment: reply,
		timestamp: new Date(),
	});

	await review.save();

	return review;
};

/**
 * Service: editReview
 * Description: Updates the comment text of an existing review.
 * Security / Ownership Guard:
 *  - Strictly asserts that `review.userId` matches the caller's `userId`.
 *  - Rejects attempts by unauthorized third parties to modify reviews.
 * Returns: The updated Review document.
 */
const editReview = async (reviewId: string, userId: string, updatedComment: string) => {
	if (!Types.ObjectId.isValid(reviewId) || !Types.ObjectId.isValid(userId)) {
		throw new Error("Invalid review or user ID");
	}

	const reviewObjectId = new Types.ObjectId(reviewId);

	const review = await Review.findById(reviewObjectId);

	if (!review) {
		throw new Error("Review not found");
	}

	// Ownership validation
	if (review.userId.toString() !== userId) {
		throw new Error("You are not authorized to edit this review");
	}

	review.comment = updatedComment;
	await review.save();

	return review;
};

/**
 * Service: deleteReview
 * Description: Deletes a review document from the database.
 * Security / Ownership Guard:
 *  - Strictly verifies that the authenticated user matches the review author (`review.userId`).
 * Returns: The deleted Review document.
 */
const deleteReview = async (reviewId: string, userId: string) => {
	if (!Types.ObjectId.isValid(reviewId) || !Types.ObjectId.isValid(userId)) {
		throw new Error("Invalid review or user ID");
	}

	const reviewObjectId = new Types.ObjectId(reviewId);

	const review = await Review.findById(reviewObjectId);

	if (!review) {
		throw new Error("Review not found");
	}

	// Ownership validation
	if (review.userId.toString() !== userId) {
		throw new Error("You are not authorized to delete this review");
	}

	await Review.findByIdAndDelete(reviewObjectId);

	// Also update parent product references and rating aggregates
	const product = await Product.findById(review.productId);
	if (product) {
		if (Array.isArray(product.reviews)) {
			product.reviews = product.reviews.filter(
				(id: any) => id.toString() !== reviewObjectId.toString()
			);
		}
		const allReviews = await Review.find({ productId: review.productId });
		const totalReviews = allReviews.length;
		const avgRating = totalReviews > 0
			? allReviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / totalReviews
			: 0;
		product.totalReviews = totalReviews;
		product.rating = Math.round(avgRating * 10) / 10;
		await product.save();
	}

	return review;
};

/**
 * Service: deleteReply
 * Description: Removes a specific reply from a review's discussion thread.
 * Security / Ownership Guard:
 *  - Finds the reply subdocument by `replyId`.
 *  - Verifies that the caller's `userId` matches `reply.userId`.
 * Returns: The updated Review document with the reply removed.
 */
const deleteReply = async (reviewId: string, replyId: string, userId: string) => {
	const reviewObjectId = new Types.ObjectId(reviewId);
	const replyObjectId = new Types.ObjectId(replyId);

	const review = await Review.findById(reviewObjectId);
	if (!review) {
		throw new Error("Review not found");
	}

	const replyIndex = review.replies.findIndex((r) => r._id && r._id.toString() === replyObjectId.toString());
	if (replyIndex === -1) {
		throw new Error("Reply not found");
	}

	const reply = review.replies[replyIndex];

	if (!reply || !reply._id) {
		throw new Error("Reply does not exist or has no _id");
	}

	// Ownership check: only the reply author can delete their reply
	if (reply.userId.toString() !== userId.toString()) {
		throw new Error("You are not authorized to delete this reply");
	}

	review.replies.splice(replyIndex, 1);

	await review.save();

	return review;
};

export const ReviewService = {
	createReview,
	getAllReviews,
	getReviewsByProductId,
	likeReview,
	replyToReview,
	editReview,
	deleteReview,
	deleteReply
};

