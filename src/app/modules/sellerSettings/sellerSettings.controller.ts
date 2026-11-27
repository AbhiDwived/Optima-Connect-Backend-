import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { SellerSettings } from './sellerSettings.model';

/**
 * Controller: SellerSettingsController.getSettings
 * Description: Retrieves global seller monetization options (subscription and commission models).
 * Design Pattern:
 *  - Implements a lazy bootstrap singleton pattern: If no configuration document exists
 *    in the database yet (e.g. fresh installation or seed), an initial default document
 *    is automatically created on-the-fly to guarantee callers never receive null.
 * Response: 200 OK with the active `SellerSettings` document.
 */
const getSettings = catchAsync(async (_req: Request, res: Response) => {
  let settings = await SellerSettings.findOne();
  if (!settings) {
    settings = await SellerSettings.create({});
  }

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Seller settings retrieved successfully',
    data: settings,
  });
});

/**
 * Controller: SellerSettingsController.updateSettings
 * Description: Updates the platform-wide seller monetization toggles.
 * User Context:
 *  - Restricted to authenticated administrators (`adminMiddleware`).
 * Body:
 *  - `subscriptionEnabled`: boolean - Whether merchants can select subscription plans.
 *  - `commissionEnabled`: boolean - Whether merchants can select commission per sale.
 * Response: 200 OK with the updated `SellerSettings` document.
 */
const updateSettings = catchAsync(async (req: Request, res: Response) => {
  const { subscriptionEnabled, commissionEnabled } = req.body;
  
  let settings = await SellerSettings.findOne();
  if (!settings) {
    settings = await SellerSettings.create({ subscriptionEnabled, commissionEnabled });
  } else {
    settings.subscriptionEnabled = subscriptionEnabled;
    settings.commissionEnabled = commissionEnabled;
    await settings.save();
  }

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Seller settings updated successfully',
    data: settings,
  });
});

export const SellerSettingsController = {
  getSettings,
  updateSettings,
};