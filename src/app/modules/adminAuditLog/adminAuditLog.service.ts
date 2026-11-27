import { AdminAuditLog } from './adminAuditLog.model';
import logger from '../../utils/logger';

type LogAdminActionParams = {
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: Record<string, unknown>;
};

/**
 * Saves an admin action to the audit log.
 * Errors are caught and logged so audit failure does not break the main admin operation.
 */
export const logAdminAction = async (params: LogAdminActionParams): Promise<void> => {
  try {
    await AdminAuditLog.create(params);
  } catch (error) {
    logger.error('Failed to write admin audit log:', error);
  }
};

/**
 * Gets recent admin actions sorted by newest first.
 * Uses .lean() for faster query performance and lower memory usage.
 */
export const getRecentAdminActions = async (limit = 100) => {
  return AdminAuditLog.find().sort({ createdAt: -1 }).limit(limit).lean();
};
