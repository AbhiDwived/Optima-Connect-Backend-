import { IBlog } from './blog.interface';
import { Blog } from './blog.model';
import { submitToIndexNow } from '../../utils/indexnow';
import config from '../../config';
import logger from '../../utils/logger';
import { memoryCache } from '../../utils/memoryCache';
import { triggerOnDemandRevalidation } from '../../utils/revalidation';

const revalidateBlogPaths = (blog: { slug?: string } | null, source: string) => {
  if (!blog) return;
  const paths = ['/blog'];
  const tags = ['blog'];
  if (blog.slug) {
    paths.push(`/blog/${blog.slug}`);
    tags.push(`blog-${blog.slug}`);
  }
  triggerOnDemandRevalidation({ paths, tags, source }).catch((err) =>
    logger.error(`Failed to trigger revalidation for blog ${blog?.slug}:`, err?.message)
  );
};

// Creates a new blog post, sets published timestamp if applicable, and notifies search engines via IndexNow
const createBlog = async (payload: Partial<IBlog>, userId?: string): Promise<IBlog> => {
  if (payload.status === 'published' && !payload.publishedAt) {
    payload.publishedAt = new Date();
  }
  const result = await Blog.create({ ...payload, ...(userId && { createdBy: userId }) });

  // Invalidate cached blog listings
  memoryCache.invalidatePrefix('blog:');

  // Trigger on-demand ISR revalidation and Cloudflare purge for the blog list and new post
  if (result.status === 'published') {
    revalidateBlogPaths(result, 'createBlog');
  }

  // Pings search engines (Bing, Yandex, etc.) via IndexNow API so the new post is indexed immediately
  if (result.status === 'published' && result.slug) {
    const domainUrl = config.domain_url || 'https://www.optimaconnect.in';
    const blogUrl = `${domainUrl.replace(/\/$/, '')}/blog/${result.slug}`;
    submitToIndexNow([blogUrl]).catch((err) =>
      logger.error('IndexNow blog creation submit failed:', err?.message)
    );
  }

  return result;
};

// Admin query: retrieves all blog posts matching status and category filters, sorted by newest first
const getAllBlogs = async (filters: { status?: string; category?: string }): Promise<IBlog[]> => {
  const query: Record<string, unknown> = {};
  if (filters.status) query.status = filters.status;
  if (filters.category) query.category = filters.category;
  const result = await Blog.find(query).sort({ createdAt: -1 }).lean();
  return result as IBlog[];
};

// Public query: retrieves all published articles sorted by recency using .lean() for fast performance
const getPublishedBlogs = async (category?: string): Promise<IBlog[]> => {
  const cacheKey = `blog:published:${category || 'all'}`;
  const cached = memoryCache.get<IBlog[]>(cacheKey);
  if (cached) return cached;

  const query: Record<string, unknown> = { status: 'published' };
  if (category) query.category = category;
  const result = await Blog.find(query)
    .select('_id title slug category author excerpt featuredImage views publishedAt createdAt updatedAt tags')
    .sort({ createdAt: -1, publishedAt: -1, _id: -1 })
    .lean();

  memoryCache.set(cacheKey, result as IBlog[], 300);
  return result as IBlog[];
};

// Retrieves paginated blog cards excluding heavy content body to save bandwidth and improve page load speed
const getPublishedBlogSummaries = async (category?: string, page = 1, limit = 36) => {
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(60, Math.max(1, limit));
  const cacheKey = `blog:summaries:${category || 'all'}:${safePage}:${safeLimit}`;
  const cached = memoryCache.get<{ blogs: unknown[]; total: number; page: number; limit: number }>(cacheKey);
  if (cached) return cached;

  const query: Record<string, unknown> = { status: 'published' };
  if (category) query.category = category;

  const [blogs, total] = await Promise.all([
    Blog.find(query)
      .select('_id title slug category author excerpt featuredImage views publishedAt createdAt updatedAt tags')
      .sort({ createdAt: -1, publishedAt: -1, _id: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Blog.countDocuments(query),
  ]);

  const result = { blogs, total, page: safePage, limit: safeLimit };
  memoryCache.set(cacheKey, result, 300);
  return result;
};

// Retrieves a single blog post by its MongoDB ID for admin editing
const getBlogById = async (id: string): Promise<IBlog | null> => {
  return await Blog.findById(id);
};

// Finds a post by its slug and optionally increments the view counter atomically
const getBlogBySlug = async (slug: string, incrementViews = false): Promise<IBlog | null> => {
  if (incrementViews) {
    return await Blog.findOneAndUpdate({ slug }, { $inc: { views: 1 } }, { new: true });
  }
  return await Blog.findOne({ slug });
};

// Updates a blog post, assigns publishedAt timestamp if published for the first time, and notifies IndexNow
const updateBlog = async (id: string, payload: Partial<IBlog>): Promise<IBlog | null> => {
  if (payload.status === 'published' && !payload.publishedAt) {
    const existing = await Blog.findById(id).select('publishedAt');
    if (!existing?.publishedAt) {
      payload.publishedAt = new Date();
    }
  }
  const result = await Blog.findByIdAndUpdate(id, payload, { new: true, runValidators: true });

  if (result && result.status === 'published' && result.slug) {
    const domainUrl = config.domain_url || 'https://www.optimaconnect.in';
    const blogUrl = `${domainUrl.replace(/\/$/, '')}/blog/${result.slug}`;
    submitToIndexNow([blogUrl]).catch((err) =>
      logger.error('IndexNow blog update submit failed:', err?.message)
    );
  }

  memoryCache.invalidatePrefix('blog:');

  if (result) {
    revalidateBlogPaths(result, 'updateBlog');
  }

  return result;
};

// Permanently deletes a blog post by its ID
const deleteBlog = async (id: string): Promise<IBlog | null> => {
  memoryCache.invalidatePrefix('blog:');
  const deleted = await Blog.findByIdAndDelete(id);
  if (deleted) {
    revalidateBlogPaths(deleted, 'deleteBlog');
  }
  return deleted;
};

export const BlogService = {
  createBlog,
  getAllBlogs,
  getPublishedBlogs,
  getPublishedBlogSummaries,
  getBlogById,
  getBlogBySlug,
  updateBlog,
  deleteBlog,
};
