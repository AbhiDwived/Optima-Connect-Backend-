import Checkout from '../../checkout/checkout.model';
import { Lead } from '../lead/lead.model';
import { ILead } from '../lead/lead.interface';

/**
 * Display labels for lead origin channels when explicit UTM tags are absent.
 */
const SOURCE_TYPE_LABELS: Record<string, string> = {
  contactForm: 'Contact Form',
  inquiry: 'Product Inquiry / RFQ',
  manual: 'Manually Added',
};

/**
 * Classifies a lead into a standardized marketing channel based on its UTM parameters.
 * 
 * Rules:
 * - Google + organic medium -> 'SEO'
 * - Google + other medium -> 'Google Ads'
 * - Facebook / Meta / Instagram -> 'Facebook'
 * - WhatsApp -> 'WhatsApp'
 * - LinkedIn -> 'LinkedIn'
 * - Email / Newsletter -> 'Email'
 * - Fallback with UTM: 'Other (<source>)'
 * - Fallback without UTM: 'Unattributed — <form source>'
 * 
 * @param lead The lead document containing UTM properties
 * @returns Clean channel categorization string
 */
const classifyChannel = (lead: ILead): string => {
  const source = lead.utmSource?.toLowerCase();
  const medium = lead.utmMedium?.toLowerCase();

  if (source) {
    if (source.includes('google')) return medium === 'organic' ? 'SEO' : 'Google Ads';
    if (source.includes('facebook') || source.includes('meta') || source.includes('instagram')) return 'Facebook';
    if (source.includes('whatsapp')) return 'WhatsApp';
    if (source.includes('linkedin')) return 'LinkedIn';
    if (source.includes('email') || source.includes('newsletter')) return 'Email';
    return `Other (${lead.utmSource})`;
  }

  return `Unattributed — ${SOURCE_TYPE_LABELS[lead.sourceType] ?? lead.sourceType}`;
};

/**
 * Performs last-touch revenue attribution matching orders to pre-existing lead records.
 * 
 * Attribution Algorithm:
 * 1. Pulls all non-canceled orders (filtered by optional date range) and all historical leads.
 * 2. Groups leads by customer email into a fast-lookup in-memory map.
 * 3. For each placed order, matches against leads registered with the same email prior to the order date.
 * 4. Selects the most recent lead touchpoint (last-touch heuristic) and classifies its marketing channel.
 * 5. Aggregates financial revenue and volume by channel, while recording attribution quality metrics.
 * 
 * @param from Optional start date ISO string
 * @param to Optional end date ISO string
 * @returns Comprehensive channel attribution breakdown and confidence metrics
 */
const getRevenueByChannel = async (from?: string, to?: string) => {
  const dateQuery =
    from || to
      ? { orderDate: { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to) }) } }
      : {};

  const orders = await Checkout.find({ status: { $ne: 'Canceled' }, ...dateQuery }).select(
    'shippingDetails grandTotal totalAmount orderDate'
  );
  const leads = await Lead.find().select('email sourceType utmSource utmMedium utmCampaign createdAt');

  const leadByEmail = new Map<string, typeof leads>();
  leads.forEach((lead) => {
    if (!lead.email) return;
    const key = lead.email.toLowerCase();
    const list = leadByEmail.get(key) ?? [];
    list.push(lead);
    leadByEmail.set(key, list);
  });

  const bySource: Record<string, { revenue: number; orders: number }> = {};
  let leadMatchedRevenue = 0;
  let leadMatchedOrders = 0;
  let utmMatchedOrders = 0;

  for (const order of orders) {
    const email = order.shippingDetails?.email?.toLowerCase();
    const amount = order.grandTotal ?? order.totalAmount ?? 0;
    const orderPlacedAt = new Date(order.orderDate);
    const candidateLeads = email ? leadByEmail.get(email) ?? [] : [];

    const matchedLead = candidateLeads
      .filter((lead) => lead.createdAt && new Date(lead.createdAt) <= orderPlacedAt)
      .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime())[0];

    const channel = matchedLead ? classifyChannel(matchedLead) : 'Direct / No Matching Lead';
    bySource[channel] = bySource[channel] ?? { revenue: 0, orders: 0 };
    bySource[channel].revenue += amount;
    bySource[channel].orders += 1;

    if (matchedLead) {
      leadMatchedRevenue += amount;
      leadMatchedOrders += 1;
      if (matchedLead.utmSource) utmMatchedOrders += 1;
    }
  }

  const totalRevenue = Object.values(bySource).reduce((sum, s) => sum + s.revenue, 0);
  const totalOrders = Object.values(bySource).reduce((sum, s) => sum + s.orders, 0);

  return {
    model: 'lastTouchLeadMatch',
    modelNote:
      'Last-touch: an order is credited to the most recent Lead (by shipping email) created before the order. When that lead has real UTM data (utmSource/utmMedium captured at form submission), the channel is a genuine marketing channel (SEO/Google Ads/Facebook/WhatsApp/Email). When it does not, the order is labeled "Unattributed — <form>" rather than force-fit into a channel — this is not true multi-touch attribution, since no UTM capture currently reaches this backend from the storefront forms.',
    dataQuality: {
      totalOrders,
      leadMatchedOrders,
      utmMatchedOrders,
      utmCoveragePercent: leadMatchedOrders ? Math.round((utmMatchedOrders / leadMatchedOrders) * 100) : 0,
    },
    totalRevenue,
    totalOrders,
    leadMatchedRevenue,
    leadMatchedOrders,
    bySource,
  };
};

export const AttributionService = {
  getRevenueByChannel,
};

