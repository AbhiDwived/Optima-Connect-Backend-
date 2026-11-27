import { EventLog } from './eventLog.model';
import { IEventLog, TEventType } from './eventLog.interface';
import { User } from '../../user/user.model';
import { Inquiry } from '../../inquiry/inquiry.model';
import { Types } from 'mongoose';

/**
 * Inserts a single telemetry record into the database.
 * If the event has a valid userId, automatically retroactively stitches previous
 * anonymous guest events from this session to the identified user.
 * 
 * @param payload Object containing event type, optional session/user IDs, page URL, and metadata
 * @returns The newly created event log document
 */
const logEvent = async (payload: {
  eventType: TEventType;
  sessionId?: string;
  userId?: string;
  pageUrl?: string;
  metadata?: Record<string, unknown>;
}): Promise<IEventLog> => {
  // Session Unification: retroactively attribute guest events to newly identified user
  if (payload.sessionId && payload.userId && Types.ObjectId.isValid(payload.userId)) {
    try {
      await EventLog.updateMany(
        {
          sessionId: payload.sessionId,
          $or: [{ userId: null }, { userId: { $exists: false } }, { userId: '' }],
        },
        { $set: { userId: payload.userId } }
      );
    } catch {
      // Do not block event ingestion if background stitching fails
    }
  }

  return await EventLog.create(payload);
};

/**
 * Queries marketing event logs using dynamic filters.
 * Enforces a safety limit of 500 documents and orders results descending by date
 * to protect server memory while returning the most recent telemetry first.
 * 
 * @param filters Optional filtering parameters (eventType, sessionId, date range: from, to)
 * @returns Array of matching event log entries
 */
const getEvents = async (filters: {
  eventType?: string;
  sessionId?: string;
  from?: string;
  to?: string;
}): Promise<IEventLog[]> => {
  const query: Record<string, unknown> = {};
  if (filters.eventType) query.eventType = filters.eventType;
  if (filters.sessionId) query.sessionId = filters.sessionId;
  if (filters.from || filters.to) {
    query.createdAt = {
      ...(filters.from && { $gte: new Date(filters.from) }),
      ...(filters.to && { $lte: new Date(filters.to) }),
    };
  }
  return await EventLog.find(query).sort({ createdAt: -1 }).limit(500);
};

/**
 * Aggregates event telemetry over the trailing 30 days.
 * 
 * Computes:
 * - Total events tracked in the last 30 days.
 * - Breakdown of event frequency grouped by eventType.
 * - Count of unique user sessions (deduplicated via Set) to assess visitor reach.
 * 
 * @returns Summary object with total30d, byType breakdown, and uniqueSessions count
 */
const getSummary = async () => {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const events = await EventLog.find({ createdAt: { $gte: thirtyDaysAgo } });
  const byType: Record<string, number> = {};
  events.forEach((e) => {
    byType[e.eventType] = (byType[e.eventType] ?? 0) + 1;
  });

  return {
    total30d: events.length,
    byType,
    uniqueSessions: new Set(events.map((e) => e.sessionId).filter(Boolean)).size,
  };
};

/**
 * Retrieves a chronological journey timeline for a specific user or session.
 * Seamlessly joins events performed before login (as guest) with events after login.
 */
const getUserTimeline = async (identifier: { userId?: string; sessionId?: string }) => {
  const conditions = [];
  if (identifier.userId) conditions.push({ userId: identifier.userId });
  if (identifier.sessionId) conditions.push({ sessionId: identifier.sessionId });

  // If userId is provided, look up all sessions this user was active on to include pre-login guest events
  if (identifier.userId) {
    try {
      const userSessions = await EventLog.distinct('sessionId', { userId: identifier.userId });
      const validSessions = userSessions.filter(Boolean);
      if (validSessions.length > 0) {
        conditions.push({ sessionId: { $in: validSessions } });
      }
    } catch {
      // Continue if session query fails
    }
  }

  if (conditions.length === 0) {
    return { events: [], userProfile: null, summary: null };
  }

  const query = conditions.length === 1 ? conditions[0] : { $or: conditions };
  const events = await EventLog.find(query).sort({ createdAt: -1 }).limit(300);

  let userProfile: any = null;
  const targetUserId = identifier.userId || events.find((e) => e.userId)?.userId;
  if (targetUserId && Types.ObjectId.isValid(targetUserId)) {
    userProfile = await User.findOne({
      _id: targetUserId,
      role: { $nin: ['admin', 'seller', 'superadmin'] },
    })
      .select('name email phone role lastActiveAt')
      .lean();
  }

  // If userProfile not resolved by ID, extract contact info from event metadata or inquiries
  if (!userProfile && events.length > 0) {
    let extractedPhone: string | null = null;
    let extractedEmail: string | null = null;
    let extractedName: string | null = null;

    for (const e of events) {
      const meta = (e.metadata || {}) as any;
      const p = meta.phone || meta.userPhone || meta.customerPhone || meta.mobile;
      if (!extractedPhone && p) extractedPhone = String(p).trim();
      const em = meta.email || meta.userEmail || meta.customerEmail;
      if (!extractedEmail && em) extractedEmail = String(em).trim();
      const n = meta.name || meta.userName || meta.customerName || meta.fullName;
      if (!extractedName && n && n !== 'B2B Guest') extractedName = String(n).trim();
    }

    if (extractedPhone || extractedEmail) {
      const orQuery: any[] = [];
      if (extractedPhone) {
        const digits = extractedPhone.replace(/\D/g, '').slice(-10);
        if (digits.length >= 10) orQuery.push({ phone: new RegExp(digits) });
      }
      if (extractedEmail && extractedEmail.includes('@') && !extractedEmail.endsWith('@visitor.optimaconnect.in')) {
        orQuery.push({ email: extractedEmail.toLowerCase() });
      }

      if (orQuery.length > 0) {
        userProfile = await User.findOne({
          $or: orQuery,
          role: { $nin: ['admin', 'seller', 'superadmin'] },
        })
          .select('name email phone role lastActiveAt')
          .lean();
      }
    }

    // If still not matched to a User, check Inquiries
    if (!userProfile) {
      let inquiryDoc: any = null;
      if (identifier.sessionId) {
        inquiryDoc = await Inquiry.findOne({
          $or: [
            { 'metadata.sessionId': identifier.sessionId },
            ...(extractedPhone ? [{ phone: new RegExp(extractedPhone.replace(/\D/g, '').slice(-10)) }] : []),
          ],
        }).sort({ createdAt: -1 }).lean();
      } else if (extractedPhone) {
        const digits = extractedPhone.replace(/\D/g, '').slice(-10);
        if (digits.length >= 10) {
          inquiryDoc = await Inquiry.findOne({ phone: new RegExp(digits) }).sort({ createdAt: -1 }).lean();
        }
      }

      if (inquiryDoc) {
        userProfile = {
          name: inquiryDoc.name,
          email: inquiryDoc.email,
          phone: inquiryDoc.phone,
          role: 'lead',
          lastActiveAt: events[0]?.createdAt,
        };
      } else if (extractedPhone || extractedEmail) {
        userProfile = {
          name: extractedName || (extractedPhone ? `Visitor (${extractedPhone.slice(-4)})` : 'Guest Visitor'),
          email: extractedEmail || null,
          phone: extractedPhone || null,
          role: extractedPhone ? 'lead' : 'guest',
          lastActiveAt: events[0]?.createdAt,
        };
      }
    }
  }

  const pageViews = events.filter((e) => e.eventType === 'pageView');
  const productViews = events.filter((e) => e.eventType === 'productClick');
  const cartAdds = events.filter((e) => e.eventType === 'addToCart');
  const cartRemoves = events.filter((e) => e.eventType === 'removeFromCart');
  const checkouts = events.filter((e) => e.eventType === 'checkout');
  const searches = events.filter((e) => e.eventType === 'search');

  // Estimate active cart items from timeline events
  const addedProductsMap: Record<string, { name: string; price: number; quantity: number; image?: string }> = {};
  for (const add of [...cartAdds].reverse()) {
    const meta = (add.metadata || {}) as any;
    const pid = meta.productId || meta.id || 'unknown';
    if (!addedProductsMap[pid]) {
      addedProductsMap[pid] = {
        name: meta.productName || meta.name || 'Product',
        price: Number(meta.price) || 0,
        quantity: Number(meta.quantity) || 1,
        image: meta.image || meta.imageUrl || '',
      };
    } else {
      addedProductsMap[pid].quantity += Number(meta.quantity) || 1;
    }
  }

  for (const rem of cartRemoves) {
    const meta = (rem.metadata || {}) as any;
    const pid = meta.productId || meta.id;
    if (pid && addedProductsMap[pid]) {
      delete addedProductsMap[pid];
    }
  }

  const activeCartItems = Object.values(addedProductsMap);
  const cartTotalValue = activeCartItems.reduce((acc, curr) => acc + curr.price * curr.quantity, 0);

  const hasPurchasedOrCheckout = checkouts.length > 0 || events.some((e) => e.eventType === 'purchase');
  const isCartAbandoned = activeCartItems.length > 0 && !hasPurchasedOrCheckout;

  const firstEvent = events[events.length - 1];
  const allRefs = events.map((e) => (e.metadata as any)?.referrer).filter(Boolean);
  const trafficSource = classifyTrafficSource(
    allRefs,
    firstEvent?.pageUrl || '/',
    (firstEvent?.metadata as any)?.utm_source
  );

  return {
    events,
    userProfile,
    summary: {
      totalEvents: events.length,
      pagesVisitedCount: pageViews.length,
      productsViewedCount: productViews.length,
      searchesCount: searches.length,
      cartAdditionsCount: cartAdds.length,
      hasCheckout: checkouts.length > 0,
      isCartAbandoned,
      activeCartItems,
      cartTotalValue,
      firstSeenAt: events[events.length - 1]?.createdAt,
      lastSeenAt: events[0]?.createdAt,
      trafficSource,
      landingPage: firstEvent?.pageUrl || '/',
    },
  };
};

export interface TrafficSourceData {
  channel: 'google' | 'direct' | 'ai' | 'otherSearch' | 'referral' | 'social';
  label: string;
  referrer?: string;
  landingPage?: string;
}

export const classifyTrafficSource = (
  allReferrers: any[] = [],
  landingPage = '',
  utmSource = ''
): TrafficSourceData => {
  const refs = (allReferrers || []).filter(Boolean).map((r) => String(r).toLowerCase());
  const utm = String(utmSource || '').toLowerCase();
  const page = String(landingPage || '').toLowerCase();
  const primaryRef = (allReferrers || []).find(Boolean) || '';

  const isGoogle =
    refs.some(
      (r) =>
        r.includes('google.com') ||
        r.includes('googlequicksearchbox') ||
        r.includes('google.co.in')
    ) || utm.includes('google');
  if (isGoogle) {
    return {
      channel: 'google',
      label: 'Google Search',
      referrer: primaryRef,
      landingPage,
    };
  }

  const isAi =
    refs.some(
      (r) =>
        r.includes('chatgpt.com') ||
        r.includes('duck.ai') ||
        r.includes('perplexity') ||
        r.includes('copilot') ||
        r.includes('openai.com')
    ) ||
    utm.includes('chatgpt') ||
    page.includes('utm_source=chatgpt');
  if (isAi) {
    return {
      channel: 'ai',
      label: 'AI Search (ChatGPT)',
      referrer: primaryRef,
      landingPage,
    };
  }

  const isBing = refs.some((r) => r.includes('bing.com'));
  if (isBing) {
    return {
      channel: 'otherSearch',
      label: 'Bing Search',
      referrer: primaryRef,
      landingPage,
    };
  }

  const isYahoo = refs.some((r) => r.includes('yahoo.com'));
  if (isYahoo) {
    return {
      channel: 'otherSearch',
      label: 'Yahoo Search',
      referrer: primaryRef,
      landingPage,
    };
  }

  const isDuck = refs.some((r) => r.includes('duckduckgo.com'));
  if (isDuck) {
    return {
      channel: 'otherSearch',
      label: 'DuckDuckGo',
      referrer: primaryRef,
      landingPage,
    };
  }

  const isSocial = refs.some(
    (r) =>
      r.includes('facebook.com') ||
      r.includes('instagram.com') ||
      r.includes('linkedin.com') ||
      r.includes('youtube.com') ||
      r.includes('t.co') ||
      r.includes('twitter.com')
  );
  if (isSocial) {
    return {
      channel: 'social',
      label: 'Social Media',
      referrer: primaryRef,
      landingPage,
    };
  }

  const isWhatsApp =
    refs.some(
      (r) =>
        r.includes('wa.me') ||
        r.includes('whatsapp.com') ||
        r.includes('telegram') ||
        r.includes('t.me')
    ) || utm.includes('whatsapp');
  if (isWhatsApp) {
    return {
      channel: 'direct',
      label: 'WhatsApp Chat',
      referrer: primaryRef,
      landingPage,
    };
  }

  const isExternalReferral = refs.some(
    (r) => !r.includes('optimaconnect.in') && r.startsWith('http')
  );
  if (isExternalReferral) {
    return {
      channel: 'referral',
      label: 'Referral Link',
      referrer: primaryRef,
      landingPage,
    };
  }

  return {
    channel: 'direct',
    label: 'Direct / WhatsApp',
    referrer: primaryRef,
    landingPage,
  };
};

export interface LiveSessionsOptions {
  limit?: number;
  page?: number;
  onlyWithCart?: boolean;
  days?: number;
  startDate?: string;
  endDate?: string;
  search?: string;
  userType?: 'all' | 'users' | 'guests';
  statusFilter?: 'all' | 'leads' | 'cart' | 'abandoned' | 'users' | 'guests';
  channel?: 'all' | 'google' | 'direct' | 'ai' | 'otherSearch' | 'referral' | 'social';
  minSteps?: number;
}

/**
 * Aggregates visitor sessions grouped by session or registered user.
 * Supports configurable time windows (e.g. 1, 7, 30 days, or all-time), custom date boundaries (startDate, endDate), and live user searching.
 * Only returns visitor journeys that have completed a minimum number of steps (default: 3 steps).
 */
const getLiveSessions = async (options: LiveSessionsOptions) => {
  const minSteps = options.minSteps !== undefined ? Math.max(1, Number(options.minSteps)) : 1;

  // Exclude admin and seller accounts from Customer Journey telemetry
  let excludedUserIds: string[] = [];
  try {
    const adminOrSellerUsers = await User.find({
      role: { $in: ['admin', 'seller', 'superadmin'] },
    })
      .select('_id')
      .lean();
    excludedUserIds = adminOrSellerUsers.map((u) => u._id.toString());
  } catch {
    excludedUserIds = [];
  }

  const matchStage: Record<string, any> = {
    sessionId: { $not: /^(sess_test_|test_)/i },
    pageUrl: { $ne: '/test' },
    'metadata.test': { $ne: true },
  };

  const isExplicitSearch = Boolean(options.search && options.search.trim());
  const defaultDays = isExplicitSearch ? 0 : 7;
  const days = options.days !== undefined ? Number(options.days) : defaultDays;

  if (options.startDate || options.endDate) {
    const dateQuery: Record<string, any> = {};
    if (options.startDate) {
      const start = new Date(options.startDate);
      if (typeof options.startDate === 'string' && options.startDate.length === 10) {
        start.setHours(0, 0, 0, 0);
      }
      dateQuery.$gte = start;
    }
    if (options.endDate) {
      const end = new Date(options.endDate);
      if (typeof options.endDate === 'string' && options.endDate.length === 10) {
        end.setHours(23, 59, 59, 999);
      }
      dateQuery.$lte = end;
    }
    matchStage.createdAt = dateQuery;
  } else if (days > 0) {
    matchStage.createdAt = { $gte: new Date(Date.now() - days * 24 * 60 * 60 * 1000) };
  }

  if (options.userType === 'users') {
    matchStage.userId = { $exists: true, $nin: [null, '', ...excludedUserIds] };
  } else if (options.userType === 'guests') {
    matchStage.userId = { $in: [null, ''] };
    matchStage.sessionId = { $exists: true, $nin: [null, ''] };
  } else {
    matchStage.$or = [
      { sessionId: { $exists: true, $nin: [null, ''] } },
      { userId: { $exists: true, $nin: [null, '', ...excludedUserIds] } },
    ];
  }

  // Pre-search registered users if a search term is specified
  let matchedUsers: Array<{
    _id: any;
    name?: string;
    email?: string;
    phone?: string;
    role?: string;
    lastActiveAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
  }> = [];
  let matchedUserIds: string[] = [];

  if (isExplicitSearch) {
    const sTerm = options.search!.trim();
    const sRegex = new RegExp(sTerm, 'i');

    try {
      matchedUsers = await User.find({
        $or: [{ name: sRegex }, { email: sRegex }, { phone: sRegex }],
        role: { $nin: ['admin', 'seller', 'superadmin'] },
      })
        .select('name email phone role lastActiveAt createdAt updatedAt')
        .limit(50)
        .lean();

      matchedUserIds = matchedUsers.map((u) => u._id.toString());
    } catch {
      matchedUsers = [];
    }

    const searchConditions: any[] = [
      { sessionId: sRegex },
      { 'metadata.productName': sRegex },
      { 'metadata.phone': sRegex },
      { 'metadata.userPhone': sRegex },
      { 'metadata.customerPhone': sRegex },
      { 'metadata.mobile': sRegex },
      { 'metadata.email': sRegex },
      { 'metadata.userEmail': sRegex },
      { 'metadata.customerEmail': sRegex },
      { 'metadata.name': sRegex },
      { 'metadata.userName': sRegex },
      { 'metadata.customerName': sRegex },
      { pageUrl: sRegex },
    ];
    if (matchedUserIds.length > 0) {
      searchConditions.push({ userId: { $in: matchedUserIds } });
    }

    matchStage.$and = matchStage.$and || [];
    matchStage.$and.push({ $or: searchConditions });
  }

  const rawSessions = await EventLog.aggregate([
    { $match: matchStage },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: { $ifNull: ['$sessionId', '$userId'] },
        sessionId: { $first: '$sessionId' },
        userId: { $first: '$userId' },
        userIds: { $addToSet: '$userId' },
        lastActiveAt: { $first: '$createdAt' },
        firstSeenAt: { $last: '$createdAt' },
        lastEventType: { $first: '$eventType' },
        lastPageUrl: { $first: '$pageUrl' },
        landingPageUrl: { $last: '$pageUrl' },
        lastMetadata: { $first: '$metadata' },
        allReferrers: { $addToSet: '$metadata.referrer' },
        utmSource: { $last: '$metadata.utm_source' },
        totalEvents: { $sum: 1 },
        eventTypes: { $addToSet: '$eventType' },
        eventPhones: {
          $addToSet: {
            $ifNull: [
              '$metadata.phone',
              {
                $ifNull: [
                  '$metadata.userPhone',
                  { $ifNull: ['$metadata.customerPhone', '$metadata.mobile'] },
                ],
              },
            ],
          },
        },
        eventEmails: {
          $addToSet: {
            $ifNull: [
              '$metadata.email',
              { $ifNull: ['$metadata.userEmail', '$metadata.customerEmail'] },
            ],
          },
        },
        eventNames: {
          $addToSet: {
            $ifNull: [
              '$metadata.name',
              {
                $ifNull: [
                  '$metadata.userName',
                  { $ifNull: ['$metadata.customerName', '$metadata.fullName'] },
                ],
              },
            ],
          },
        },
        productViews: {
          $push: {
            $cond: [
              { $eq: ['$eventType', 'productClick'] },
              {
                name: '$metadata.productName',
                price: '$metadata.price',
                id: '$metadata.productId',
                image: '$metadata.image',
              },
              '$$REMOVE',
            ],
          },
        },
        cartEvents: {
          $push: {
            $cond: [
              { $in: ['$eventType', ['addToCart', 'removeFromCart', 'checkout']] },
              {
                type: '$eventType',
                name: '$metadata.productName',
                price: '$metadata.price',
                quantity: '$metadata.quantity',
                image: '$metadata.image',
              },
              '$$REMOVE',
            ],
          },
        },
      },
    },
    ...(isExplicitSearch ? [] : [{ $match: { totalEvents: { $gte: minSteps } } }]),
    { $sort: { lastActiveAt: -1 } },
  ], { allowDiskUse: true });

  // Lookup user names for sessions with userId
  const userIdsToLookup = rawSessions
    .flatMap((s) => [s.userId, ...(Array.isArray(s.userIds) ? s.userIds : [])])
    .filter((id) => id && Types.ObjectId.isValid(id));

  const usersMap = new Map();
  // Include already-found matchedUsers
  matchedUsers.forEach((u) => usersMap.set(u._id.toString(), u));

  const missingUserIds = userIdsToLookup.filter((id) => !usersMap.has(id));
  if (missingUserIds.length > 0) {
    const foundUsers = await User.find({ _id: { $in: missingUserIds } })
      .select('name email phone role lastActiveAt createdAt updatedAt')
      .lean();
    foundUsers.forEach((u: any) => usersMap.set(u._id.toString(), u));
  }

  // Extract all distinct phones and emails from sessions to query User and Inquiry collections in batch
  const sessionPhonesMap = new Map<string, string>();
  const sessionEmailsMap = new Map<string, string>();
  const sessionNamesMap = new Map<string, string>();

  const phoneQueryRegexes: RegExp[] = [];
  const emailQueries: string[] = [];

  rawSessions.forEach((s) => {
    const sid = String(s.sessionId || s._id);
    const validPhones = (Array.isArray(s.eventPhones) ? s.eventPhones : [])
      .filter((p: any) => p && typeof p === 'string' && p.trim().length >= 6)
      .map((p: string) => p.trim());
    const validEmails = (Array.isArray(s.eventEmails) ? s.eventEmails : [])
      .filter((e: any) => e && typeof e === 'string' && e.includes('@'))
      .map((e: string) => e.trim().toLowerCase());
    const validNames = (Array.isArray(s.eventNames) ? s.eventNames : [])
      .filter((n: any) => n && typeof n === 'string' && n.trim().length >= 2)
      .map((n: string) => n.trim());

    if (validPhones.length > 0) {
      const bestPhone = validPhones[0];
      sessionPhonesMap.set(sid, bestPhone);
      const digits = bestPhone.replace(/\D/g, '').slice(-10);
      if (digits.length >= 10) {
        phoneQueryRegexes.push(new RegExp(digits));
      }
    }
    if (validEmails.length > 0) {
      sessionEmailsMap.set(sid, validEmails[0]);
      emailQueries.push(validEmails[0]);
    }
    if (validNames.length > 0) {
      sessionNamesMap.set(sid, validNames[0]);
    }
  });

  // Batch query Users by phone or email
  if (phoneQueryRegexes.length > 0 || emailQueries.length > 0) {
    const orClauses: any[] = [];
    if (phoneQueryRegexes.length > 0) orClauses.push({ phone: { $in: phoneQueryRegexes } });
    if (emailQueries.length > 0) orClauses.push({ email: { $in: emailQueries } });

    try {
      const matchedByContact = await User.find({ $or: orClauses })
        .select('name email phone role lastActiveAt createdAt updatedAt')
        .lean();
      matchedByContact.forEach((u: any) => {
        usersMap.set(u._id.toString(), u);
        if (u.phone) {
          const digits = u.phone.replace(/\D/g, '').slice(-10);
          usersMap.set(`phone_${digits}`, u);
        }
        if (u.email) {
          usersMap.set(`email_${u.email.toLowerCase()}`, u);
        }
      });
    } catch {}
  }

  // Batch query Inquiries by phone or email to get lead contact details
  const inquiriesMap = new Map<string, any>();
  if (phoneQueryRegexes.length > 0 || emailQueries.length > 0) {
    const inqOr: any[] = [];
    if (phoneQueryRegexes.length > 0) inqOr.push({ phone: { $in: phoneQueryRegexes } });
    if (emailQueries.length > 0) inqOr.push({ email: { $in: emailQueries } });

    try {
      const recentInquiries = await Inquiry.find({ $or: inqOr })
        .select('name email phone source createdAt')
        .sort({ createdAt: -1 })
        .lean();
      recentInquiries.forEach((inq: any) => {
        if (inq.phone) {
          const digits = inq.phone.replace(/\D/g, '').slice(-10);
          if (!inquiriesMap.has(`phone_${digits}`)) {
            inquiriesMap.set(`phone_${digits}`, inq);
          }
        }
        if (inq.email && !inquiriesMap.has(`email_${inq.email.toLowerCase()}`)) {
          inquiriesMap.set(`email_${inq.email.toLowerCase()}`, inq);
        }
      });
    } catch {}
  }

  const processed = rawSessions.map((session) => {
    // If any event in this session was tagged with a userId, resolve that user
    let resolvedUserId =
      session.userId ||
      (Array.isArray(session.userIds)
        ? session.userIds.find((id: any) => id && id !== 'null' && id !== 'undefined' && Types.ObjectId.isValid(id))
        : null);

    const sid = String(session.sessionId || session._id);
    const sessionPhone = sessionPhonesMap.get(sid);
    const sessionEmail = sessionEmailsMap.get(sid);
    const sessionName = sessionNamesMap.get(sid);

    const phoneDigits = sessionPhone ? sessionPhone.replace(/\D/g, '').slice(-10) : '';

    // Check if user is linked by ID or by phone or by email
    let userDoc = resolvedUserId ? usersMap.get(resolvedUserId) : null;
    if (!userDoc && phoneDigits) {
      userDoc = usersMap.get(`phone_${phoneDigits}`);
    }
    if (!userDoc && sessionEmail) {
      userDoc = usersMap.get(`email_${sessionEmail}`);
    }

    if (userDoc && !resolvedUserId) {
      resolvedUserId = userDoc._id.toString();
    }

    // If still no userDoc, check if lead is in inquiries
    const leadDoc =
      (phoneDigits ? inquiriesMap.get(`phone_${phoneDigits}`) : null) ||
      (sessionEmail ? inquiriesMap.get(`email_${sessionEmail}`) : null);

    const effectivePhone = userDoc?.phone || leadDoc?.phone || sessionPhone || null;
    const effectiveEmail = userDoc?.email || leadDoc?.email || sessionEmail || null;
    const effectiveName =
      userDoc?.name ||
      leadDoc?.name ||
      sessionName ||
      (effectivePhone ? `Visitor (${String(effectivePhone).slice(-4)})` : (resolvedUserId ? 'Registered User' : 'Guest Visitor'));

    const effectiveRole = userDoc?.role || (effectivePhone || effectiveEmail ? 'lead' : 'guest');

    const hasCart = session.eventTypes?.includes('addToCart');
    const hasCheckout = session.eventTypes?.includes('checkout');
    const hasPurchase = session.eventTypes?.includes('purchase');
    const isAbandoned = hasCart && !hasCheckout && !hasPurchase;

    const meta = (session.lastMetadata || {}) as any;
    let deviceType: 'mobile' | 'tablet' | 'desktop' = meta.deviceType;
    if (!deviceType && meta.screenResolution) {
      const width = parseInt(meta.screenResolution, 10);
      if (!isNaN(width)) {
        deviceType = width < 768 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';
      }
    }
    const browser = meta.browser || 'Web';

    const trafficSource = classifyTrafficSource(
      session.allReferrers,
      session.landingPageUrl,
      session.utmSource
    );

    return {
      sessionId: session.sessionId || session._id,
      userId: resolvedUserId || null,
      userName: effectiveName,
      userEmail: effectiveEmail,
      userPhone: effectivePhone,
      userRole: effectiveRole,
      deviceType: deviceType || 'desktop',
      browser: browser || 'Web',
      lastActiveAt: session.lastActiveAt
        ? new Date(session.lastActiveAt).toISOString()
        : userDoc?.lastActiveAt
        ? new Date(userDoc.lastActiveAt).toISOString()
        : null,
      firstSeenAt: session.firstSeenAt
        ? new Date(session.firstSeenAt).toISOString()
        : userDoc?.createdAt
        ? new Date(userDoc.createdAt).toISOString()
        : null,
      lastEventType: session.lastEventType,
      lastPageUrl: session.lastPageUrl,
      landingPageUrl: session.landingPageUrl || session.lastPageUrl || '/',
      trafficSource,
      totalEvents: session.totalEvents,
      productsViewed: session.productViews || [],
      cartEventsCount: session.cartEvents?.length || 0,
      hasCart,
      hasCheckout,
      isAbandoned,
    };
  });

  // When an admin explicitly searches for a registered user by name/phone/email,
  // ensure we find their actual events even if their session was not in rawSessions:
  if (isExplicitSearch && matchedUserIds.length > 0 && options.userType !== 'guests') {
    try {
      for (const u of matchedUsers) {
        const uid = u._id.toString();
        if (excludedUserIds.includes(uid)) continue;
        const alreadyPresent = processed.find((p) => p.userId === uid);

        if (alreadyPresent) {
          if (u.lastActiveAt && !alreadyPresent.lastActiveAt) {
            alreadyPresent.lastActiveAt = new Date(u.lastActiveAt).toISOString();
          }
        } else {
          // Strictly only include if user has real telemetry events recorded in EventLog
          const userEventsCount = await EventLog.countDocuments({ userId: uid });
          if (userEventsCount > 0) {
            const lastUserEvent = await EventLog.findOne({ userId: uid }).sort({ createdAt: -1 }).lean();
            if (lastUserEvent) {
              const meta = (lastUserEvent.metadata || {}) as any;
              processed.push({
                sessionId: lastUserEvent.sessionId || uid,
                userId: uid,
                userName: u.name || 'Customer',
                userEmail: u.email || null,
                userPhone: u.phone || null,
                userRole: u.role || 'user',
                deviceType: meta.deviceType || 'desktop',
                browser: meta.browser || 'Web',
                lastActiveAt: lastUserEvent.createdAt
                  ? new Date(lastUserEvent.createdAt).toISOString()
                  : u.lastActiveAt
                  ? new Date(u.lastActiveAt).toISOString()
                  : null,
                firstSeenAt: u.createdAt
                  ? new Date(u.createdAt).toISOString()
                  : lastUserEvent.createdAt
                  ? new Date(lastUserEvent.createdAt).toISOString()
                  : null,
                lastEventType: lastUserEvent.eventType,
                lastPageUrl: lastUserEvent.pageUrl || '/',
                landingPageUrl: lastUserEvent.pageUrl || '/',
                trafficSource: classifyTrafficSource(
                  [(meta as any)?.referrer],
                  lastUserEvent.pageUrl || '/',
                  (meta as any)?.utm_source
                ),
                totalEvents: userEventsCount,
                productsViewed: [],
                cartEventsCount: 0,
                hasCart: false,
                hasCheckout: lastUserEvent.eventType === 'purchase',
                isAbandoned: false,
              });
            }
          }
        }
      }
    } catch {
      // Continue if user query fails
    }
  }

  // Final sort by lastActiveAt descending
  processed.sort((a, b) => {
    const timeA = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
    const timeB = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
    return timeB - timeA;
  });

  // Apply minSteps strictly to anonymous sessions without contact details,
  // while always preserving identified leads (with phone/email) and explicit search results.
  // Never show admin, seller, or superadmin in customer journey.
  let finalResult = processed.filter(
    (s) =>
      ((s.totalEvents || 0) >= minSteps || Boolean(s.userPhone) || Boolean(s.userEmail) || isExplicitSearch) &&
      s.userRole !== 'admin' &&
      s.userRole !== 'seller' &&
      s.userRole !== 'superadmin' &&
      (!s.userId || !excludedUserIds.includes(String(s.userId)))
  );

  if (options.statusFilter === 'leads') {
    finalResult = finalResult.filter((s) => s.userPhone || s.userEmail || s.userRole === 'lead');
  } else if (options.statusFilter === 'abandoned') {
    finalResult = finalResult.filter((s) => s.isAbandoned);
  } else if (options.statusFilter === 'cart') {
    finalResult = finalResult.filter((s) => s.hasCart);
  } else if (options.statusFilter === 'users') {
    finalResult = finalResult.filter((s) => s.userId || (s.userRole && s.userRole !== 'guest' && s.userRole !== 'lead'));
  } else if (options.statusFilter === 'guests') {
    finalResult = finalResult.filter((s) => !s.userId);
  } else {
    if (options.userType === 'users') {
      finalResult = finalResult.filter((s) => s.userId || (s.userRole && s.userRole !== 'guest' && s.userRole !== 'lead'));
    } else if (options.userType === 'guests') {
      finalResult = finalResult.filter((s) => !s.userId);
    }
    if (options.onlyWithCart) {
      finalResult = finalResult.filter((s) => s.hasCart);
    }
  }

  if (options.channel && options.channel !== 'all') {
    finalResult = finalResult.filter((s) => s.trafficSource?.channel === options.channel);
  }

  // Prioritize actionable verified leads with real phone/email contact details at the top,
  // then sort chronologically by most recent activity
  finalResult.sort((a, b) => {
    const hasContactA = Boolean(a.userPhone || (a.userEmail && !String(a.userEmail).includes('@guest')));
    const hasContactB = Boolean(b.userPhone || (b.userEmail && !String(b.userEmail).includes('@guest')));
    if (hasContactA && !hasContactB) return -1;
    if (!hasContactA && hasContactB) return 1;
    const timeA = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
    const timeB = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
    return timeB - timeA;
  });

  const page = Math.max(1, Number(options.page) || 1);
  const limit = Math.max(1, Number(options.limit) || 50);
  const total = finalResult.length;
  const totalPages = Math.ceil(total / limit) || 1;
  const startIndex = (page - 1) * limit;
  const paginated = finalResult.slice(startIndex, startIndex + limit);

  // Accurate overall stats computed across ALL matching sessions in the range (not just page 1)
  const stats = {
    totalSessions: total,
    activeCarts: finalResult.filter((s) => s.hasCart).length,
    abandonedCarts: finalResult.filter((s) => s.isAbandoned).length,
    totalProductViews: finalResult.reduce(
      (acc, s) => acc + (Array.isArray(s.productsViewed) ? s.productsViewed.length : 0),
      0
    ),
    trafficSources: {
      google: finalResult.filter((s) => s.trafficSource?.channel === 'google').length,
      direct: finalResult.filter((s) => s.trafficSource?.channel === 'direct').length,
      ai: finalResult.filter((s) => s.trafficSource?.channel === 'ai').length,
      otherSearch: finalResult.filter((s) => s.trafficSource?.channel === 'otherSearch').length,
      referral: finalResult.filter((s) => s.trafficSource?.channel === 'referral').length,
      social: finalResult.filter((s) => s.trafficSource?.channel === 'social').length,
    },
  };

  // Build daily breakdown summary from finalResult (sorted latest day first)
  const dailyMap = new Map<string, {
    date: string;
    totalSessions: number;
    leadsCount: number;
    cartCount: number;
    abandonedCount: number;
    totalEvents: number;
    googleCount: number;
    directCount: number;
    aiCount: number;
  }>();

  for (const s of finalResult) {
    if (!s.lastActiveAt) continue;
    try {
      const d = new Date(s.lastActiveAt);
      if (isNaN(d.getTime())) continue;
      const dStr = d.toISOString().slice(0, 10);
      const existing = dailyMap.get(dStr) || {
        date: dStr,
        totalSessions: 0,
        leadsCount: 0,
        cartCount: 0,
        abandonedCount: 0,
        totalEvents: 0,
        googleCount: 0,
        directCount: 0,
        aiCount: 0,
      };
      existing.totalSessions += 1;
      existing.totalEvents += s.totalEvents || 0;
      if (s.hasCart) existing.cartCount += 1;
      if (s.isAbandoned) existing.abandonedCount += 1;
      if (s.userPhone || s.userEmail || s.userRole === 'lead') existing.leadsCount += 1;
      if (s.trafficSource?.channel === 'google') existing.googleCount += 1;
      if (s.trafficSource?.channel === 'direct') existing.directCount += 1;
      if (s.trafficSource?.channel === 'ai') existing.aiCount += 1;
      dailyMap.set(dStr, existing);
    } catch {
      // Ignore unparseable dates
    }
  }

  const dailySummary = Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date));

  return {
    sessions: paginated,
    total,
    page,
    limit,
    totalPages,
    stats,
    dailySummary,
  };
};

export const EventLogService = {
  logEvent,
  getEvents,
  getSummary,
  getUserTimeline,
  getLiveSessions,
};


