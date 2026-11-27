import express from 'express';
import { auth } from '../../../middlewares/auth';
import { ActivityLogController } from './activityLog.controller';

const router = express.Router();

/**
 * GET /
 * Allowed roles: Marketing personnel ('marketing').
 * Action: Retrieves marketing audit activity logs with optional module and date filters.
 */
router.get('/', auth('marketing'), ActivityLogController.getActivity);

/**
 * GET /trash
 * Allowed roles: Marketing personnel ('marketing').
 * Action: Retrieves soft-deleted marketing records available for recovery.
 */
router.get('/trash', auth('marketing'), ActivityLogController.getTrash);

/**
 * POST /trash/:id/restore
 * Allowed roles: Marketing personnel ('marketing').
 * Action: Restores a soft-deleted marketing entity back into active state.
 */
router.post('/trash/:id/restore', auth('marketing'), ActivityLogController.restoreFromTrash);

export const ActivityLogRoutes = router;
