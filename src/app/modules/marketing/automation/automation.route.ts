import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { AutomationController } from './automation.controller';
import { AutomationValidation } from './automation.validation';

const router = express.Router();

/**
 * Route: POST /api/v1/marketing/automation/run
 * Purpose: On-demand execution to evaluate all active automation rules against live data.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.post('/run', auth('marketing'), AutomationController.runRules);

/**
 * Route: POST /api/v1/marketing/automation
 * Purpose: Create a new automated monitoring and remediation rule.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing'), validateRequest(createRuleValidationSchema).
 */
router.post(
  '/',
  auth('marketing'),
  validateRequest(AutomationValidation.createRuleValidationSchema),
  AutomationController.createRule
);

/**
 * Route: GET /api/v1/marketing/automation
 * Purpose: Retrieve all configured automation rules sorted newest first.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/', auth('marketing'), AutomationController.getAllRules);

/**
 * Route: PUT /api/v1/marketing/automation/:id
 * Purpose: Update triggers, thresholds, or actions of an existing automation rule.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.put('/:id', auth('marketing'), AutomationController.updateRule);

/**
 * Route: DELETE /api/v1/marketing/automation/:id
 * Purpose: Permanently remove an automation rule.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.delete('/:id', auth('marketing'), AutomationController.deleteRule);

export const AutomationRoutes = router;

