import express from 'express';
import { auth } from '../../../middlewares/auth';
import { BackupController } from './backup.controller';

const router = express.Router();

/**
 * Route: POST /api/v1/marketing/backup
 * Purpose: Trigger an on-demand snapshot of all marketing collections, uploading JSON to AWS S3.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.post('/', auth('marketing'), BackupController.createBackup);

/**
 * Route: GET /api/v1/marketing/backup/history
 * Purpose: Retrieve a list of recent backup runs with status and size details.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/history', auth('marketing'), BackupController.getHistory);

/**
 * Route: GET /api/v1/marketing/backup/:id
 * Purpose: Retrieve details of a specific backup run by its database ID.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/:id', auth('marketing'), BackupController.getById);

export const BackupRoutes = router;

