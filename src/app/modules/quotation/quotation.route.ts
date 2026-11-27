import express from 'express';
import { QuotationController } from './quotation.controller';
import { auth } from '../../middlewares/auth';
import { USER_ROLE } from '../user/user.constants';

const router = express.Router();

// Public customer web-view route (unprotected, secured by unique publicToken)
router.get('/public/:token', QuotationController.getQuotationByPublicToken);

// Admin-only quotation management routes
router.get(
  '/stats',
  auth(USER_ROLE.admin),
  QuotationController.getQuotationStats
);

router.post(
  '/',
  auth(USER_ROLE.admin),
  QuotationController.createQuotation
);

router.get(
  '/',
  auth(USER_ROLE.admin),
  QuotationController.getAllQuotations
);

router.get(
  '/:id',
  auth(USER_ROLE.admin),
  QuotationController.getQuotationById
);

router.patch(
  '/:id',
  auth(USER_ROLE.admin),
  QuotationController.updateQuotation
);

router.patch(
  '/:id/status',
  auth(USER_ROLE.admin),
  QuotationController.updateQuotationStatus
);

router.delete(
  '/:id',
  auth(USER_ROLE.admin),
  QuotationController.deleteQuotation
);

export const QuotationRoutes = router;
