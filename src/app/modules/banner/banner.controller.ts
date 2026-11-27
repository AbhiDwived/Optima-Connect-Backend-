import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { BannerService } from './banner.service';

// Handles creating a new banner from request body and returns HTTP 201
const createBanner = catchAsync(async (req: Request, res: Response) => {
  const result = await BannerService.createBanner(req.body);
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Banner created successfully',
    data: result,
  });
});

// Retrieves all banners with optional filtering by type from query params (e.g. ?type=homepage_hero)
const getAllBanners = catchAsync(async (req: Request, res: Response) => {
  const { type } = req.query;
  const result = await BannerService.getAllBanners(type as string);
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Banners retrieved successfully',
    data: result,
  });
});

// Retrieves the single highest-priority active banner for a specific type
const getActiveBanner = catchAsync(async (req: Request, res: Response) => {
  const { type } = req.query;
  const result = await BannerService.getActiveBanner(type as string);
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Active banner retrieved successfully',
    data: result,
  });
});

// Retrieves all active banners and sets HTTP Cache-Control headers for CDN caching
const getActiveBanners = catchAsync(async (req: Request, res: Response) => {
  const { type } = req.query;
  const result = await BannerService.getActiveBanners(type as string);
  res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Active banners retrieved successfully',
    data: result,
  });
});

// Retrieves a single banner by MongoDB ID or slug/title/link from params
const getBannerByIdOrSlug = catchAsync(async (req: Request, res: Response) => {
  const { idOrSlug } = req.params;
  const result = await BannerService.getBannerByIdOrSlug(idOrSlug);
  
  if (!result) {
    return sendResponse(res, {
      statusCode: 404,
      success: false,
      message: 'Banner not found',
      data: null,
    });
  }

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Banner retrieved successfully',
    data: result,
  });
});

// Updates an existing banner by its ID from params and updated fields from body
const updateBanner = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await BannerService.updateBanner(id, req.body);
  
  if (!result) {
    return sendResponse(res, {
      statusCode: 404,
      success: false,
      message: 'Banner not found',
      data: null,
    });
  }

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Banner updated successfully',
    data: result,
  });
});

// Deletes a banner by its ID from params
const deleteBanner = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await BannerService.deleteBanner(id);
  
  if (!result) {
    return sendResponse(res, {
      statusCode: 404,
      success: false,
      message: 'Banner not found',
      data: null,
    });
  }

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Banner deleted successfully',
    data: result,
  });
});

// Toggles the isActive boolean flag for a banner by its ID from params
const toggleBannerStatus = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await BannerService.toggleBannerStatus(id);
  
  if (!result) {
    return sendResponse(res, {
      statusCode: 404,
      success: false,
      message: 'Banner not found',
      data: null,
    });
  }

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Banner status updated successfully',
    data: result,
  });
});

export const BannerController = {
  createBanner,
  getAllBanners,
  getActiveBanner,
  getActiveBanners,
  getBannerByIdOrSlug,
  updateBanner,
  deleteBanner,
  toggleBannerStatus,
};
