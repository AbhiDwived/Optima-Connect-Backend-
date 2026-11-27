import mongoose from 'mongoose';

/**
 * Human-readable mapping of Mongoose connection readyState codes.
 * - 0: disconnected
 * - 1: connected (healthy)
 * - 2: connecting (in-flight handshake)
 * - 3: disconnecting (graceful shutdown)
 */
const DB_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Platform background cron tasks known to run on automated schedules.
 */
const KNOWN_CRON_JOBS = ['monthlyTaxReport', 'sellerValidityJob', 'shiprocketTrackingSync'];

/**
 * Collects live operational metrics for the running application and database.
 * 
 * Provides:
 * - Server process uptime and memory usage (converted to MB).
 * - MongoDB connection health based on Mongoose readyState.
 * - Inventory of registered cron jobs.
 * - Clear disclosure of telemetry not yet instrumented to avoid misleading dashboard data.
 * 
 * @returns Comprehensive system health diagnostic snapshot
 */
const getSystemHealth = () => {
  const dbState = mongoose.connection.readyState;
  const memory = process.memoryUsage();

  return {
    server: {
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
      memoryUsedMb: Math.round(memory.heapUsed / 1024 / 1024),
      memoryTotalMb: Math.round(memory.heapTotal / 1024 / 1024),
    },
    database: {
      status: DB_STATE_LABELS[dbState] ?? 'unknown',
      isHealthy: dbState === 1,
    },
    cronJobs: {
      configured: KNOWN_CRON_JOBS,
      note: 'Last-run/last-success status is not currently tracked by these jobs — each would need to write a heartbeat record for this to be real data, not yet instrumented.',
    },
    notInstrumented: [
      'Search index health',
      'Cache hit rate',
      'CDN status',
      'Image-optimization queue depth',
      'Background job queue depth',
      'Centralized application error logs',
    ],
    notInstrumentedNote:
      'This platform does not currently have monitoring wired up for these — showing fabricated numbers here would be worse than showing nothing. Real values would require adding actual instrumentation (e.g., a queue library with introspection, a logging service) first.',
  };
};

export const SystemHealthService = {
  getSystemHealth,
};

