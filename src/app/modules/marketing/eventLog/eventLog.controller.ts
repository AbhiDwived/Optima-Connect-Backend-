import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { Types } from 'mongoose';
import { extractToken, verifyAccessToken, findUserByEmail } from '../../../middlewares/authCore';
import { EventLogService } from './eventLog.service';

/**
 * Controller: Records a new marketing/storefront telemetry event.
 * Request: req.body containing eventType, optional sessionId, userId, pageUrl, and metadata.
 * Response: 201 Created with the created event's database ID.
 */
const track = catchAsync(async (req: Request, res: Response) => {
  let userId = req.body.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    try {
      const token = extractToken(req);
      if (token) {
        const decoded = verifyAccessToken(token);
        if (decoded?.email) {
          const user = await findUserByEmail(decoded.email, { excludePassword: true });
          if (user?._id) {
            userId = user._id.toString();
          }
        }
      }
    } catch {
      // Do not block telemetry tracking if token verification fails
    }
  }

  // If still not identified, check if metadata carries a phone number or email belonging to a registered user
  if (!userId && req.body.metadata) {
    try {
      const meta = req.body.metadata;
      const rawPhone = meta.phone || meta.userPhone || meta.customerPhone || meta.mobile;
      const rawEmail = meta.email || meta.userEmail || meta.customerEmail;
      const queryOr: any[] = [];

      if (rawPhone) {
        const digits = String(rawPhone).replace(/\D/g, '').slice(-10);
        if (digits.length >= 10) {
          queryOr.push({ phone: new RegExp(digits) });
        }
      }
      if (rawEmail && typeof rawEmail === 'string' && rawEmail.includes('@') && !rawEmail.endsWith('@visitor.optimaconnect.in')) {
        queryOr.push({ email: rawEmail.trim().toLowerCase() });
      }

      if (queryOr.length > 0) {
        const { User } = await import('../../user/user.model');
        const matched = await User.findOne({ $or: queryOr }).select('_id').lean();
        if (matched?._id) {
          userId = matched._id.toString();
        }
      }
    } catch {
      // Fail silently if lookup fails
    }
  }

  // If a valid userId was resolved, link past anonymous events of this session
  if (userId && req.body.sessionId) {
    try {
      const { EventLog } = await import('./eventLog.model');
      await EventLog.updateMany(
        {
          sessionId: req.body.sessionId,
          $or: [{ userId: null }, { userId: { $exists: false } }, { userId: '' }],
        },
        { $set: { userId } }
      ).catch(() => {});
    } catch {
      // Non-blocking
    }
  }

  const result = await EventLogService.logEvent({
    ...req.body,
    ...(userId && { userId }),
  });
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Event logged successfully', data: { _id: result._id } });
});

/**
 * Controller: Retrieves a filtered list of marketing events.
 * Request: req.query containing optional eventType, sessionId, and date boundaries (from, to).
 * Response: 200 OK with an array of matching event log entries.
 */
const getEvents = catchAsync(async (req: Request, res: Response) => {
  const result = await EventLogService.getEvents(req.query);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Events retrieved successfully', data: result });
});

/**
 * Controller: Generates a high-level summary of telemetry events over the trailing 30 days.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with total count, category breakdowns, and distinct session count.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await EventLogService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

/**
 * Controller: Retrieves a detailed customer journey timeline for a specific userId or sessionId.
 */
const getTimeline = catchAsync(async (req: Request, res: Response) => {
  const { userId, sessionId } = req.query as { userId?: string; sessionId?: string };
  const result = await EventLogService.getUserTimeline({ userId, sessionId });
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Timeline retrieved successfully', data: result });
});

/**
 * Controller: Retrieves recent visitor sessions grouped by session or user.
 */
const getLiveSessions = catchAsync(async (req: Request, res: Response) => {
  const { limit, page, onlyWithCart, days, startDate, endDate, search, userType, minSteps, statusFilter, channel } = req.query as {
    limit?: string;
    page?: string;
    onlyWithCart?: string;
    days?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
    userType?: 'all' | 'users' | 'guests';
    minSteps?: string;
    statusFilter?: 'all' | 'leads' | 'cart' | 'abandoned' | 'users' | 'guests';
    channel?: 'all' | 'google' | 'direct' | 'ai' | 'otherSearch' | 'referral' | 'social';
  };
  const result = await EventLogService.getLiveSessions({
    limit: limit ? Number(limit) : 50,
    page: page ? Number(page) : 1,
    onlyWithCart: onlyWithCart === 'true',
    days: days !== undefined ? Number(days) : undefined,
    startDate,
    endDate,
    search,
    userType,
    statusFilter,
    channel,
    minSteps: minSteps !== undefined ? Number(minSteps) : 1,
  });
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Live sessions retrieved successfully',
    meta: {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPage: result.totalPages,
      stats: result.stats,
      dailySummary: result.dailySummary,
    },
    data: result.sessions,
  });
});

export const EventLogController = {
  track,
  getEvents,
  getSummary,
  getTimeline,
  getLiveSessions,
};

