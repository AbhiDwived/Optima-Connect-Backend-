import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { HomepageService } from './homepage.service';

const getHomepageData = catchAsync(async (req: Request, res: Response) => {
  const apiBase = `${req.protocol}://${req.get('host')}/api`;
  const result = await HomepageService.getHomepageData(apiBase);

  // Set HTTP Cache-Control for CDN & browser caching: 60s fresh, 300s stale-while-revalidate
  res.set('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300');

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Homepage data retrieved successfully',
    data: result,
  });
});

export const HomepageController = {
  getHomepageData,
};
