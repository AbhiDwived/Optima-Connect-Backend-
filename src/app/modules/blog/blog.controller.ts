import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { BlogService } from './blog.service';

// Handles creating a new blog post and attaches the author's admin user ID (req.user._id)
const createBlog = catchAsync(async (req: Request, res: Response) => {

  const userId = req.user?._id?.toString();
  const result = await BlogService.createBlog(req.body, userId);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Blog post created successfully',
    data: result,
  });
});

// Retrieves all blog posts (drafts and published) with optional status and category filters. Admin only.
const getAllBlogs = catchAsync(async (req: Request, res: Response) => {
  const { status, category } = req.query;
  const result = await BlogService.getAllBlogs({
    status: status as string,
    category: category as string,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Blog posts retrieved successfully',
    data: result,
  });
});

// Retrieves published blog articles; returns paginated summaries with CDN caching when pagination params are sent
const getPublishedBlogs = catchAsync(async (req: Request, res: Response) => {
  const { category } = req.query;

  if (req.query.compact === 'true' || req.query.page !== undefined || req.query.limit !== undefined) {
    const result = await BlogService.getPublishedBlogSummaries(
      category as string,
      Number(req.query.page) || 1,
      Number(req.query.limit) || 36,
    );
    res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    return sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: 'Published blog summaries retrieved successfully',
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPage: Math.ceil(result.total / result.limit),
      },
      data: result.blogs,
    });
  }

  const result = await BlogService.getPublishedBlogs(category as string);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Published blog posts retrieved successfully',
    data: result,
  });
});

// Retrieves a specific blog post by MongoDB ID for the admin editor
const getBlogById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await BlogService.getBlogById(id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Blog post retrieved successfully',
    data: result,
  });
});

// Retrieves a published blog post by its URL slug, increments its view counter, and sets CDN cache headers
const getBlogBySlug = catchAsync(async (req: Request, res: Response) => {
  const { slug } = req.params;
  const result = await BlogService.getBlogBySlug(slug, true);
  res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Blog post retrieved successfully',
    data: result,
  });
});

// Updates an existing blog post by its ID from params with data from request body
const updateBlog = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await BlogService.updateBlog(id, req.body);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Blog post updated successfully',
    data: result,
  });
});

// Permanently deletes a blog post by its ID from params
const deleteBlog = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await BlogService.deleteBlog(id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Blog post deleted successfully',
    data: result,
  });
});

export const BlogController = {
  createBlog,
  getAllBlogs,
  getPublishedBlogs,
  getBlogById,
  getBlogBySlug,
  updateBlog,
  deleteBlog,
};
