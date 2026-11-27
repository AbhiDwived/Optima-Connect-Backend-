import { AuditLog, IAuditLog } from './audit.model';
import logger from '../../utils/logger';

export class AuditService {
  /**
   * Asynchronously records an immutable mutation event without blocking the caller.
   * Guaranteed never to throw or cause upstream API failures.
   */
  static log(entry: IAuditLog): void {
    Promise.resolve()
      .then(async () => {
        await AuditLog.create(entry);
      })
      .catch((err: unknown) => {
        logger.warn('Failed to persist audit log entry:', (err as Error | undefined)?.message || err);
      });
  }
}
