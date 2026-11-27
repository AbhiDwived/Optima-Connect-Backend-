import express from 'express';
import { BlogController } from './blog.controller';
import { auth } from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { BlogValidation } from './blog.validation';

const router = express.Router();

// Creates a new blog post. Admin only.
router.post(
  '/',
  auth('admin'),
  validateRequest(BlogValidation.createBlogValidationSchema),
  BlogController.createBlog
);

// Retrieves all blog posts (including drafts) with filters. Admin only.
router.get('/', auth('admin'), BlogController.getAllBlogs);

// Retrieves published blog articles for readers with CDN caching headers. Public route.
router.get('/published', BlogController.getPublishedBlogs);

// Retrieves a single blog post by its MongoDB ID for editing. Admin only.
router.get('/id/:id', auth('admin'), BlogController.getBlogById);

// Retrieves a published blog post by its URL slug and increments views count. Public route.
router.get('/:slug', BlogController.getBlogBySlug);

// Updates an existing blog post by its ID. Admin only.
router.put(
  '/:id',
  auth('admin'),
  validateRequest(BlogValidation.updateBlogValidationSchema),
  BlogController.updateBlog
);

// Permanently deletes a blog post by its ID. Admin only.
router.delete('/:id', auth('admin'), BlogController.deleteBlog);

export const BlogRoutes = router;
