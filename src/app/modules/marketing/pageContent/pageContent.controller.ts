import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { PageContentService } from './pageContent.service';

/**
 * Controller handler to save or update SEO content for a given route.
 * Employs an upsert pattern so that existing routes are updated and new routes are created.
 */
const upsertPageContent = catchAsync(async (req: Request, res: Response) => {
  if (!req.body || typeof req.body !== 'object' || !req.body.route) {
    return sendResponse(res, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: 'Route is required in request body',
      data: null,
    });
  }

  const result = await PageContentService.upsertPageContentIntoDb(req.body);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Page content saved successfully',
    data: result,
  });
});

/**
 * Controller handler to fetch SEO content and layout data by route.
 * Route path can be supplied via query string or path parameters.
 * Used heavily by frontend Next.js server components for metadata injection.
 */
const getPageContentByRoute = catchAsync(async (req: Request, res: Response) => {
  const route = (req.query.route as string) || req.params.route || '';
  const result = await PageContentService.getPageContentByRouteFromDb(route);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Page content retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to fetch all page content records matching administrative filters.
 * Supports filtering by contentType ('category' | 'stores' | 'product' | 'brand'), status, and search term.
 */
const getAllPageContents = catchAsync(async (req: Request, res: Response) => {
  const result = await PageContentService.getAllPageContentsFromDb(req.query);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'All page contents retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to delete a page content record.
 * Flexible resolver accepts either MongoDB ObjectId or route URL path from params, query, or body.
 */
const deletePageContent = catchAsync(async (req: Request, res: Response) => {
  const idOrRoute = req.params.id || (req.query.route as string) || (req.query.id as string) || req.body?.route || '';
  if (!idOrRoute) {
    return sendResponse(res, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: 'ID or route identifier is required for deletion',
      data: null,
    });
  }

  const result = await PageContentService.deletePageContentFromDb(idOrRoute);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Page content deleted successfully',
    data: result,
  });
});

export const PageContentController = {
  upsertPageContent,
  getPageContentByRoute,
  getAllPageContents,
  deletePageContent,
};
