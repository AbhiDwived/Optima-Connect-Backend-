import { Types } from 'mongoose';
import { ActivityLogEntry } from './activityLog.model';
import { IActivityLogEntry, TActivityModule } from './activityLog.interface';

/**
 * Persists an immutable audit log entry documenting a marketing configuration change or action.
 */
const logActivity = async (entry: {
  module: TActivityModule;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  previousValue?: unknown;
  newValue?: unknown;
  actorId?: Types.ObjectId | string;
  actorName?: string;
}): Promise<IActivityLogEntry> => {
  return await ActivityLogEntry.create(entry);
};

/**
 * Retrieves marketing activity logs according to module and date filters.
 * Applies a safety limit of 500 documents sorted in descending order of creation.
 */
const getActivity = async (filters: {
  module?: string;
  from?: string;
  to?: string;
}): Promise<IActivityLogEntry[]> => {
  const query: Record<string, unknown> = {};
  if (filters.module) query.module = filters.module;
  if (filters.from || filters.to) {
    query.createdAt = {
      ...(filters.from && { $gte: new Date(filters.from) }),
      ...(filters.to && { $lte: new Date(filters.to) }),
    };
  }
  return await ActivityLogEntry.find(query).sort({ createdAt: -1 }).limit(500);
};

export const ActivityLogService = {
  logActivity,
  getActivity,
};
