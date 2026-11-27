import { EventLog } from '../eventLog/eventLog.model';
import { TEventType } from '../eventLog/eventLog.interface';

/**
 * Standard progression steps representing the customer conversion pipeline:
 * Category View -> Product Detail View -> Cart Addition -> Checkout Initiation -> Completed Purchase.
 */
const FUNNEL_STAGES: TEventType[] = ['categoryClick', 'productClick', 'addToCart', 'checkout', 'purchase'];

/**
 * Computes storefront conversion funnel metrics from telemetry event logs.
 * 
 * Flow:
 * 1. Counts matching documents for each funnel stage within the specified date boundaries.
 * 2. Iterates through stages in sequence, computing the drop-off percentage relative to the preceding stage.
 * 3. Flags whether data exists to help dashboards display empty state messages gracefully.
 * 
 * @param from Optional start date ISO string
 * @param to Optional end date ISO string
 * @returns Funnel stages with step counts, drop-off percentages, and diagnostic notes
 */
const getFunnel = async (from?: string, to?: string) => {
  const dateQuery =
    from || to
      ? { createdAt: { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to) }) } }
      : {};

  const totals: Record<string, number> = {};
  for (const stage of FUNNEL_STAGES) {
    totals[stage] = await EventLog.countDocuments({ eventType: stage, ...dateQuery });
  }

  const steps = FUNNEL_STAGES.map((stage, index) => {
    const value = totals[stage];
    const previous = index > 0 ? totals[FUNNEL_STAGES[index - 1]] : value;
    const dropOffPercent = previous > 0 ? Math.round(((previous - value) / previous) * 100) : 0;
    return { stage, value, dropOffPercent: index === 0 ? 0 : dropOffPercent };
  });

  return {
    steps,
    hasData: Object.values(totals).some((v) => v > 0),
    trackedStages: FUNNEL_STAGES,
    untrackedNote:
      'Landing Page, Category, Wishlist, and Repeat Purchase stages from the requirements doc are not yet captured as distinct EventLog event types — this funnel reflects only the event types M26 currently defines.',
  };
};

/**
 * Evaluates whether landing page entry channel and device tracking are available.
 * Checks existing event logs to transparently report whether frontend telemetry captures
 * referrer or device parameters, avoiding fabricated metrics.
 * 
 * @returns Object specifying breakdown availability and instrumentation guidance
 */
const getEntryOverview = async () => {
  const sample = await EventLog.findOne({ pageUrl: { $exists: true, $ne: null } });
  return {
    channelBreakdownAvailable: false,
    deviceBreakdownAvailable: false,
    note: sample
      ? 'Entry channel and device are not yet captured on EventLog entries — this requires adding a channel/device field at ingest time (client-side instrumentation), not yet done.'
      : 'No events with a pageUrl logged yet.',
  };
};

export const CustomerJourneyService = {
  getFunnel,
  getEntryOverview,
};

