import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { AiRecommendation } from './aiAssistant.model';
import { IAiRecommendation } from './aiAssistant.interface';
import { Keyword } from '../keyword/keyword.model';
import { KpiMetric } from '../traffic/traffic.model';
import { ContentItem } from '../contentItem/contentItem.model';
import { ProductPerformanceService } from '../productPerformance/productPerformance.service';

/**
 * Idempotently creates a recommendation only if an identical 'open' recommendation
 * does not already exist for the specified module and entity identifier.
 */
const createIfNew = async (payload: Omit<IAiRecommendation, 'status'>): Promise<void> => {
  const existing = await AiRecommendation.findOne({
    relatedModule: payload.relatedModule,
    relatedEntityId: payload.relatedEntityId,
    status: 'open',
  });
  if (existing) return;

  await AiRecommendation.create({ ...payload, status: 'open' });
};

/**
 * Diagnostic Scanner: Keyword Rank Declines.
 *
 * Heuristic:
 * Compares `currentRank` against `previousRank`. If a keyword dropped 5 or more positions
 * (e.g. from position #3 to #9), creates an actionable alert with investigation steps.
 */
const scanRankDrops = async (): Promise<void> => {
  const keywords = await Keyword.find({ currentRank: { $exists: true }, previousRank: { $exists: true } });
  for (const k of keywords) {
    const drop = k.currentRank! - k.previousRank!;
    if (drop >= 5) {
      await createIfNew({
        triggerMetric: 'keywordRank',
        triggerValue: `"${k.term}" dropped ${drop} position(s) (now #${k.currentRank})`,
        title: `Ranking drop on "${k.term}"`,
        suggestedActions: [
          'Review the target page for recent content or technical changes',
          'Check for lost backlinks pointing to this page',
          'Compare against the current top-ranking competitor for this keyword',
        ],
        relatedModule: 'keywords',
        relatedEntityId: k._id?.toString(),
      });
    }
  }
};

/**
 * Diagnostic Scanner: Site-wide Week-over-Week Traffic Drop.
 *
 * Heuristic:
 * Aggregates organic session counts over the last 7 days and compares against the prior 7-day period.
 * If total sessions fell by 15% or more, triggers a high-priority traffic alert with diagnostic checks.
 */
const scanTrafficDrop = async (): Promise<void> => {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const [recent, previous] = await Promise.all([
    KpiMetric.find({ metricKey: 'sessions', date: { $gte: sevenDaysAgo, $lte: now } }),
    KpiMetric.find({ metricKey: 'sessions', date: { $gte: fourteenDaysAgo, $lt: sevenDaysAgo } }),
  ]);
  const recentSum = recent.reduce((sum, m) => sum + m.value, 0);
  const previousSum = previous.reduce((sum, m) => sum + m.value, 0);
  if (previousSum === 0) return;

  const dropPercent = Math.round(((previousSum - recentSum) / previousSum) * 100);
  if (dropPercent >= 15) {
    await createIfNew({
      triggerMetric: 'organicSessions',
      triggerValue: `-${dropPercent}% week-over-week (${previousSum} -> ${recentSum})`,
      title: 'Site-wide traffic drop',
      suggestedActions: [
        'Check Google Search Console for manual actions or coverage issues',
        'Review recently changed or removed pages',
        'Confirm Phase 0 technical fixes have not regressed (see Technical SEO banner)',
      ],
      relatedModule: 'traffic',
      relatedEntityId: 'site-wide',
    });
  }
};

/**
 * Diagnostic Scanner: Underperforming Catalog Products.
 *
 * Heuristic:
 * Evaluates the bottom 3 catalog listings by view-to-conversion performance from `ProductPerformanceService`.
 * Recommends optimization strategies including image quality upgrades and buying guide promotions.
 */
const scanLowPerformingProducts = async (): Promise<void> => {
  const rankings = await ProductPerformanceService.getRankings();
  for (const p of rankings.lowPerforming.slice(0, 3)) {
    await createIfNew({
      triggerMetric: 'productPerformance',
      triggerValue: `${p.viewCount} views, ${p.revenue} revenue`,
      title: `Low-performing product: "${p.name}"`,
      suggestedActions: [
        'Improve product images and description quality',
        'Add or verify brand and pricing data completeness',
        'Consider featuring this product in a campaign or buying guide',
      ],
      relatedModule: 'product-performance',
      relatedEntityId: String(p._id),
    });
  }
};

/**
 * Diagnostic Scanner: Content Freshness Decay.
 *
 * Heuristic:
 * Searches for non-archived content pieces whose `updatedAt` timestamp is older than 180 days (~6 months).
 * Proposes refreshing industry statistics, updating broken internal links, and adding fresh examples.
 */
const scanStaleContent = async (): Promise<void> => {
  const staleThreshold = new Date();
  staleThreshold.setDate(staleThreshold.getDate() - 180);

  const items = await ContentItem.find({
    editorialStatus: { $ne: 'archived' },
    updatedAt: { $lt: staleThreshold },
  });

  for (const item of items) {
    await createIfNew({
      triggerMetric: 'contentFreshness',
      triggerValue: `Not updated since ${new Date(item.updatedAt!).toLocaleDateString()}`,
      title: `Content may be stale: "${item.title}"`,
      suggestedActions: [
        'Refresh statistics and examples in the linked post',
        'Re-check internal links still point to live pages',
        'Confirm the content still matches the industrial/hardware/safety niche',
      ],
      relatedModule: 'content',
      relatedEntityId: item._id?.toString(),
    });
  }
};

/**
 * Master scanner executing all 4 heuristic diagnostic engines concurrently.
 */
const runScan = async (): Promise<void> => {
  await Promise.all([scanRankDrops(), scanTrafficDrop(), scanLowPerformingProducts(), scanStaleContent()]);
};

/**
 * Queries AI recommendations with optional status filtering.
 */
const getRecommendations = async (filters: { status?: string }): Promise<IAiRecommendation[]> => {
  const query: Record<string, unknown> = {};
  if (filters.status) query.status = filters.status;
  return await AiRecommendation.find(query).sort({ createdAt: -1 }).limit(100);
};

/**
 * Updates recommendation status with existence check.
 */
const updateStatus = async (id: string, status: IAiRecommendation['status']): Promise<IAiRecommendation> => {
  const rec = await AiRecommendation.findByIdAndUpdate(id, { status }, { new: true });
  if (!rec) {
    throw new AppError(httpStatus.NOT_FOUND, 'Recommendation not found');
  }
  return rec;
};

/**
 * Counts open versus actioned recommendations for status badges.
 */
const getSummary = async () => {
  const [open, actioned] = await Promise.all([
    AiRecommendation.countDocuments({ status: 'open' }),
    AiRecommendation.countDocuments({ status: 'actioned' }),
  ]);
  return { open, actioned };
};

export const AiAssistantService = {
  runScan,
  getRecommendations,
  updateStatus,
  getSummary,
};

