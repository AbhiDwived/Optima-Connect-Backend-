import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { KpiMetric, LandingPageMetric, PageSpeedSnapshot, ClarityLink } from './traffic.model';
import { IKpiMetric, ILandingPageMetric, IPageSpeedSnapshot, IClarityLink } from './traffic.interface';
import { ActivityLogService } from '../activityLog/activityLog.service';

/**
 * Persists a new KPI traffic metric entry and records an audit log in `ActivityLogService`.
 */
const createKpiMetric = async (
  payload: Partial<IKpiMetric>,
  userId?: string,
  userName?: string
): Promise<IKpiMetric> => {
  const metric = await KpiMetric.create({
    ...payload,
    ...(userId && { createdBy: userId }),
  });

  await ActivityLogService.logActivity({
    module: 'traffic',
    action: 'created',
    entityType: 'kpiMetric',
    entityId: metric._id?.toString(),
    summary: `Logged ${metric.metricKey} = ${metric.value} for ${new Date(metric.date).toLocaleDateString()}`,
    actorId: userId,
    actorName: userName,
  });

  return metric;
};

/**
 * Retrieves KPI time-series metrics matching the specified key and date range.
 * Sorted chronologically ascending for line chart rendering.
 */
const getKpiMetrics = async (filters: {
  metricKey?: string;
  from?: string;
  to?: string;
}): Promise<IKpiMetric[]> => {
  const query: Record<string, unknown> = {};
  if (filters.metricKey) query.metricKey = filters.metricKey;
  if (filters.from || filters.to) {
    query.date = {
      ...(filters.from && { $gte: new Date(filters.from) }),
      ...(filters.to && { $lte: new Date(filters.to) }),
    };
  }
  return await KpiMetric.find(query).sort({ date: 1 });
};

/**
 * Deletes a KPI metric entry with existence validation.
 */
const deleteKpiMetric = async (id: string): Promise<void> => {
  const metric = await KpiMetric.findByIdAndDelete(id);
  if (!metric) {
    throw new AppError(httpStatus.NOT_FOUND, 'KPI metric not found');
  }
};

/**
 * Creates or inserts landing page behavioral metrics with operator attribution.
 */
const upsertLandingPage = async (
  payload: Partial<ILandingPageMetric>,
  userId?: string
): Promise<ILandingPageMetric> => {
  return await LandingPageMetric.create({
    ...payload,
    ...(userId && { createdBy: userId }),
  });
};

/**
 * Fetches recent landing page performance records up to a limit of 200.
 */
const getLandingPages = async (): Promise<ILandingPageMetric[]> => {
  return await LandingPageMetric.find().sort({ date: -1 }).limit(200);
};

/**
 * Deletes a landing page metric record with existence check.
 */
const deleteLandingPage = async (id: string): Promise<void> => {
  const page = await LandingPageMetric.findByIdAndDelete(id);
  if (!page) {
    throw new AppError(httpStatus.NOT_FOUND, 'Landing page metric not found');
  }
};

/**
 * Calculates step-by-step conversion rates and drop-off percentages across the eCommerce checkout funnel:
 * productViews -> addToCart -> checkout -> purchases.
 *
 * Algorithm:
 * - Aggregates metric sums for each stage within the date window.
 * - Computes dropOffPercent as ((previousStage - currentStage) / previousStage) * 100.
 */
const getFunnel = async (from?: string, to?: string) => {
  const dateQuery =
    from || to
      ? { date: { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to) }) } }
      : {};

  const stages: IKpiMetric['metricKey'][] = ['productViews', 'addToCart', 'checkout', 'purchases'];
  const totals: Record<string, number> = {};

  for (const stage of stages) {
    const metrics = await KpiMetric.find({ metricKey: stage, ...dateQuery });
    totals[stage] = metrics.reduce((sum, m) => sum + m.value, 0);
  }

  const steps = stages.map((stage, index) => {
    const value = totals[stage] ?? 0;
    const previous = index > 0 ? totals[stages[index - 1]] ?? 0 : value;
    const dropOffPercent = previous > 0 ? Math.round(((previous - value) / previous) * 100) : 0;
    return { stage, value, dropOffPercent: index === 0 ? 0 : dropOffPercent };
  });

  return steps;
};

/**
 * Computes trailing 30-day traffic rollups for the executive dashboard.
 *
 * Calculations:
 * - `organicSessions30d`: Sum of all sessions in the last 30 days.
 * - `zeroClickGap`: Impressions minus clicks (identifying search queries where users saw listings but didn't click).
 * - `avgConversionRate`: Arithmetic mean of daily conversion rates.
 * - `landingPageCount`: Total unique landing pages monitored.
 */
const getSummary = async () => {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const [sessions, clicks, impressions, conversionRates] = await Promise.all([
    KpiMetric.find({ metricKey: 'sessions', date: { $gte: thirtyDaysAgo } }),
    KpiMetric.find({ metricKey: 'clicks', date: { $gte: thirtyDaysAgo } }),
    KpiMetric.find({ metricKey: 'impressions', date: { $gte: thirtyDaysAgo } }),
    KpiMetric.find({ metricKey: 'conversionRate', date: { $gte: thirtyDaysAgo } }),
  ]);

  const organicSessions30d = sessions.reduce((sum, m) => sum + m.value, 0);
  const totalClicks = clicks.reduce((sum, m) => sum + m.value, 0);
  const totalImpressions = impressions.reduce((sum, m) => sum + m.value, 0);
  const zeroClickGap = totalImpressions > 0 ? totalImpressions - totalClicks : 0;
  const avgConversionRate = conversionRates.length
    ? Math.round(
        (conversionRates.reduce((sum, m) => sum + m.value, 0) / conversionRates.length) * 100
      ) / 100
    : null;

  const landingPageCount = await LandingPageMetric.countDocuments();

  return { organicSessions30d, zeroClickGap, avgConversionRate, landingPageCount };
};

/**
 * Records a Lighthouse PageSpeed audit score.
 */
const logPageSpeed = async (payload: Partial<IPageSpeedSnapshot>): Promise<IPageSpeedSnapshot> => {
  return await PageSpeedSnapshot.create({ ...payload, source: 'manual', checkedAt: new Date() });
};

/**
 * Retrieves PageSpeed scores ordered chronologically, optionally filtered by page URL.
 */
const getPageSpeedHistory = async (pageUrl?: string): Promise<IPageSpeedSnapshot[]> => {
  const query = pageUrl ? { pageUrl } : {};
  return await PageSpeedSnapshot.find(query).sort({ checkedAt: -1 }).limit(100);
};

/**
 * Idempotently saves or updates Microsoft Clarity heatmap / recording deep links for a URL.
 */
const setClarityLink = async (pageUrl: string, clarityViewUrl: string, clarityProjectId?: string): Promise<IClarityLink> => {
  return await ClarityLink.findOneAndUpdate(
    { pageUrl },
    { clarityViewUrl, clarityProjectId, lastCheckedAt: new Date() },
    { new: true, upsert: true }
  );
};

/**
 * Lists all registered Microsoft Clarity recording URLs sorted by path.
 */
const getClarityLinks = async (): Promise<IClarityLink[]> => {
  return await ClarityLink.find().sort({ pageUrl: 1 });
};

/**
 * Categorizes landing pages into entrance doorways vs exit leaks to prioritize CRO redesigns.
 */
const getEntryExitBreakdown = async () => {
  const pages = await LandingPageMetric.find({ pageRole: { $exists: true } }).sort({ date: -1 }).limit(100);
  return {
    entry: pages.filter((p) => p.pageRole === 'entry' || p.pageRole === 'both'),
    exit: pages.filter((p) => p.pageRole === 'exit' || p.pageRole === 'both'),
  };
};

export const TrafficService = {
  createKpiMetric,
  getKpiMetrics,
  deleteKpiMetric,
  upsertLandingPage,
  getLandingPages,
  deleteLandingPage,
  getFunnel,
  getSummary,
  logPageSpeed,
  getPageSpeedHistory,
  setClarityLink,
  getClarityLinks,
  getEntryExitBreakdown,
};

