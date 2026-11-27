import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { ContentItem, ContentRevision } from './contentItem.model';
import { IContentItem, IContentScores, TContentType } from './contentItem.interface';
import { Blog } from '../../blog/blog.model';
import { BlogService } from '../../blog/blog.service';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { TrashService } from '../trash/trash.service';

/**
 * Approximates syllable count for an English word using regex vowel clusters.
 * Used in the Flesch Reading Ease algorithm to calculate average syllables per word.
 *
 * @param word - Raw string token
 * @returns Number of estimated syllables (minimum 1)
 */
const countSyllables = (word: string): number => {
  const cleaned = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!cleaned) return 0;
  const matches = cleaned.match(/[aeiouy]+/g);
  return Math.max(1, matches ? matches.length : 1);
};

/**
 * Heuristically analyzes raw HTML article content to produce SEO and readability benchmarks:
 * 1. Word Count: Total whitespace-delimited tokens excluding HTML markup.
 * 2. Headings: Count of H1 through H6 tags providing hierarchy.
 * 3. Link Classification: Distinguishes relative/internal links from external outbound citations.
 * 4. Keyword Density: Percentage of body copy consisting of the target keyword query.
 * 5. Flesch Reading Ease Score: Standard readability formula: 206.835 - 1.015*(words/sentences) - 84.6*(syllables/words).
 * 6. On-Page SEO Checklist: Scores 4 key pillars (word count >= 300, >=1 heading, >=1 internal link, keyword density 0.1-3.0%).
 *
 * @param content - HTML string from the linked blog post
 * @param targetKeyword - Focus search phrase assigned to the content item
 * @returns Comprehensive scores and breakdown metrics
 */
const computeContentScores = (content: string, targetKeyword?: string): IContentScores => {
  // Strip HTML tags to evaluate pure body text
  const text = content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const words = text.length ? text.split(' ') : [];
  const wordCount = words.length;

  const headingCount = (content.match(/<h[1-6][^>]*>/gi) ?? []).length;

  // Classify anchor tags as internal vs external
  const linkMatches = [...content.matchAll(/<a\s+[^>]*href=["']([^"']+)["']/gi)];
  let internalLinkCount = 0;
  let externalLinkCount = 0;
  linkMatches.forEach((m) => {
    const href = m[1];
    if (/^https?:\/\//i.test(href)) externalLinkCount += 1;
    else internalLinkCount += 1;
  });

  // Calculate target keyword density percentage
  let keywordDensityPercent: number | null = null;
  if (targetKeyword && wordCount > 0) {
    const kw = targetKeyword.toLowerCase();
    const occurrences = text.toLowerCase().split(kw).length - 1;
    keywordDensityPercent = Math.round((occurrences / wordCount) * 10000) / 100;
  }

  // Flesch Reading Ease computation
  const sentenceCount = Math.max(1, (text.match(/[.!?]+/g) ?? []).length);
  const syllableCount = words.reduce((sum, w) => sum + countSyllables(w), 0);
  const readabilityScoreRaw =
    wordCount > 0
      ? 206.835 - 1.015 * (wordCount / sentenceCount) - 84.6 * (syllableCount / wordCount)
      : 0;
  const readabilityScore = Math.max(0, Math.min(100, Math.round(readabilityScoreRaw)));

  // Composite 4-point SEO rubric
  let seoChecks = 0;
  const totalSeoChecks = 4;
  if (wordCount >= 300) seoChecks += 1;
  if (headingCount > 0) seoChecks += 1;
  if (internalLinkCount > 0) seoChecks += 1;
  if (keywordDensityPercent !== null && keywordDensityPercent > 0 && keywordDensityPercent <= 3) seoChecks += 1;
  const seoScore = Math.round((seoChecks / totalSeoChecks) * 100);

  return {
    wordCount,
    headingCount,
    keywordDensityPercent,
    internalLinkCount,
    externalLinkCount,
    readabilityScore,
    seoScore,
    freshnessScore: 0,
    freshnessNote: '',
  };
};

/**
 * Mapping table from marketing content types to public Blog category names.
 */
const TYPE_TO_CATEGORY: Record<TContentType, string> = {
  blog: 'Blog',
  buyingGuide: 'Buying Guide',
  faq: 'FAQ',
  comparison: 'Comparison',
};

/**
 * Appends an immutable revision audit log record for tracking content changes.
 *
 * @param contentItemId - Target content item ID
 * @param field - Field name that changed
 * @param previousValue - Old value before update
 * @param newValue - Newly applied value
 * @param userId - ID of the editor
 * @param userName - Name of the editor
 */
const logRevision = async (
  contentItemId: string,
  field: string,
  previousValue: unknown,
  newValue: unknown,
  userId?: string,
  userName?: string
) => {
  await ContentRevision.create({
    contentItemId,
    fieldChanged: field,
    previousValue,
    newValue,
    changedBy: userId,
    changedByName: userName,
  });
};

/**
 * Creates a new content item plan.
 * If createLinkedPost is true, automatically provisions an initial draft Blog post in the blog module
 * and stores its reference in blogPostId for seamless two-way integration.
 *
 * @param payload - Content item details and optional createLinkedPost flag
 * @param userId - User ID of creator
 * @param userName - User name for activity logs
 * @returns Newly created content item document
 */
const createItem = async (
  payload: Partial<IContentItem> & { createLinkedPost?: boolean },
  userId?: string,
  userName?: string
): Promise<IContentItem> => {
  const { createLinkedPost, ...itemPayload } = payload;

  // Auto-instantiate draft Blog article if requested
  if (createLinkedPost && !itemPayload.blogPostId) {
    const post = await BlogService.createBlog(
      {
        title: itemPayload.title ?? 'Untitled',
        category: TYPE_TO_CATEGORY[itemPayload.type ?? 'blog'],
        author: userName ?? 'Marketing',
        content: '',
        status: 'draft',
      },
      userId
    );
    itemPayload.blogPostId = post._id as unknown as IContentItem['blogPostId'];
  }

  const item = await ContentItem.create({ ...itemPayload, createdBy: userId });
  await ActivityLogService.logActivity({
    module: 'content',
    action: 'created',
    entityType: 'contentItem',
    entityId: item._id?.toString(),
    summary: `Planned content item "${item.title}" (${item.type})`,
    actorId: userId,
    actorName: userName,
  });
  return item;
};

/**
 * Retrieves all content items and joins live blog post details:
 * - Computes effectiveStatus: If linked post is published, reflects 'published' automatically unless archived.
 * - Enriches items with slug, views, and publishedAt timestamp.
 *
 * @returns Array of enriched content item objects ordered newest first
 */
const getAllItems = async () => {
  const items = await ContentItem.find().sort({ createdAt: -1 });
  const blogIds = items.map((i) => i.blogPostId).filter(Boolean);
  const posts = blogIds.length ? await Blog.find({ _id: { $in: blogIds } }) : [];
  const postMap = new Map(posts.map((p) => [p._id?.toString(), p]));

  return items.map((item) => {
    const doc = item.toObject();
    const linkedPost = item.blogPostId ? postMap.get(item.blogPostId.toString()) : undefined;
    const effectiveStatus =
      doc.editorialStatus === 'archived'
        ? 'archived'
        : linkedPost?.status === 'published'
        ? 'published'
        : doc.editorialStatus;

    return {
      ...doc,
      effectiveStatus,
      linkedPost: linkedPost
        ? {
            _id: linkedPost._id,
            title: linkedPost.title,
            slug: linkedPost.slug,
            status: linkedPost.status,
            views: linkedPost.views,
            publishedAt: linkedPost.publishedAt,
          }
        : null,
    };
  });
};

/**
 * Updates an existing content item and logs audit revisions for key workflow fields.
 * Monitored fields: editorialStatus, ownerLabel, reviewerLabel, isNicheAligned, grammarChecked.
 *
 * @param id - Content item MongoDB ID
 * @param payload - Fields to update
 * @param userId - ID of modifying user
 * @param userName - Name of modifying user
 * @returns Updated content item document
 */
const updateItem = async (
  id: string,
  payload: Partial<IContentItem>,
  userId?: string,
  userName?: string
): Promise<IContentItem> => {
  const item = await ContentItem.findById(id);
  if (!item) {
    throw new AppError(httpStatus.NOT_FOUND, 'Content item not found');
  }

  // Detect and record modifications to key workflow fields in revision history
  const fieldsToTrack: (keyof IContentItem)[] = [
    'editorialStatus',
    'ownerLabel',
    'reviewerLabel',
    'isNicheAligned',
    'grammarChecked',
  ];
  for (const field of fieldsToTrack) {
    if (payload[field] !== undefined && payload[field] !== item[field]) {
      await logRevision(id, field, item[field], payload[field], userId, userName);
    }
  }

  Object.assign(item, payload);
  await item.save();

  await ActivityLogService.logActivity({
    module: 'content',
    action: 'updated',
    entityType: 'contentItem',
    entityId: item._id?.toString(),
    summary: `Updated content item "${item.title}"`,
    actorId: userId,
    actorName: userName,
  });

  return item;
};

/**
 * Retrieves the revision audit trail for a specific content item.
 *
 * @param contentItemId - Target content item ID
 * @returns Chronological list of revision records (newest first)
 */
const getRevisions = async (contentItemId: string) => {
  return await ContentRevision.find({ contentItemId }).sort({ changedAt: -1 });
};

/**
 * Moves a content item to Trash before removing it from the database.
 *
 * @param id - Content item MongoDB ID
 * @param userId - ID of requesting user
 * @param userName - Name of requesting user
 */
const deleteItem = async (id: string, userId?: string, userName?: string): Promise<void> => {
  const item = await ContentItem.findById(id);
  if (!item) {
    throw new AppError(httpStatus.NOT_FOUND, 'Content item not found');
  }
  await TrashService.moveToTrash(
    'contentItem',
    item.title,
    item.toObject() as unknown as Record<string, unknown>,
    userId,
    userName
  );
  await ContentItem.findByIdAndDelete(id);
  await ActivityLogService.logActivity({
    module: 'content',
    action: 'deleted',
    entityType: 'contentItem',
    entityId: id,
    summary: `Moved content item "${item.title}" to Trash`,
    actorId: userId,
    actorName: userName,
  });
};

/**
 * Evaluates progress and completion coverage for B2B buying guides:
 * - Counts total planned buying guides
 * - Checks how many linked Blog posts are published
 *
 * @returns Object with total and published counts
 */
const getBuyingGuideCoverage = async () => {
  const buyingGuides = await ContentItem.find({ type: 'buyingGuide' });
  const publishedBlogIds = (
    await Blog.find({ _id: { $in: buyingGuides.map((b) => b.blogPostId).filter(Boolean) }, status: 'published' })
  ).map((b) => b._id?.toString());

  return {
    total: buyingGuides.length,
    published: buyingGuides.filter((b) => b.blogPostId && publishedBlogIds.includes(b.blogPostId.toString())).length,
  };
};

/**
 * Computes high-level editorial pipeline metrics:
 * - totalPlanned: Count of content ideas not yet linked to blog articles
 * - totalLinked: Count of items actively linked to blog articles
 * - nicheRework: Count of articles flagged as not aligned with core industrial niches
 *
 * @returns Summary counts object
 */
const getSummary = async () => {
  const items = await ContentItem.find();
  const nicheRework = items.filter((i) => i.isNicheAligned === false).length;
  const planned = items.filter((i) => !i.blogPostId).length;
  const linked = items.filter((i) => i.blogPostId).length;

  return { totalPlanned: planned, totalLinked: linked, nicheRework };
};

/**
 * Evaluates an existing content item's linked blog post for SEO benchmarks and content decay:
 * - Analyzes readability, word count, keyword density, and link counts.
 * - Computes Freshness Score: Linear decay from 100% down to 0% over a 180-day lifespan.
 *
 * @param id - Content item MongoDB ID
 * @returns Calculated content scores and freshness analysis
 */
const getItemScores = async (id: string): Promise<IContentScores> => {
  const item = await ContentItem.findById(id);
  if (!item) {
    throw new AppError(httpStatus.NOT_FOUND, 'Content item not found');
  }
  if (!item.blogPostId) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Content item is not linked to a Blog post yet');
  }
  const post = await Blog.findById(item.blogPostId);
  if (!post) {
    throw new AppError(httpStatus.NOT_FOUND, 'Linked Blog post not found');
  }

  const scores = computeContentScores(post.content, item.targetKeyword);

  // Calculate content freshness decay over 180-day refresh cycle
  const now = Date.now();
  const lastTouched = new Date(post.updatedAt ?? post.publishedAt ?? item.createdAt ?? now).getTime();
  const daysSinceUpdate = Math.floor((now - lastTouched) / (1000 * 60 * 60 * 24));
  const freshnessScore = Math.max(0, 100 - Math.round((daysSinceUpdate / 180) * 100));
  const freshnessNote =
    daysSinceUpdate > 180
      ? `Not updated in ${daysSinceUpdate} days — likely due for a refresh`
      : `Last touched ${daysSinceUpdate} day(s) ago`;

  return { ...scores, freshnessScore, freshnessNote };
};

export const ContentItemService = {
  createItem,
  getAllItems,
  updateItem,
  getRevisions,
  deleteItem,
  getBuyingGuideCoverage,
  getSummary,
  getItemScores,
};

