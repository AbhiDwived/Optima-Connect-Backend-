import { Request, Response } from 'express';
import httpStatus from 'http-status';
import { triggerOnDemandRevalidation } from '../../utils/revalidation';

/**
 * Controller: RevalidateController.revalidatePath
 * Description: Handles HTTP POST requests to trigger on-demand page revalidation for
 *              a targeted frontend route path passed as a query string parameter (`?path=...`).
 */
const revalidatePath = async (req: Request, res: Response) => {
  const { path } = req.query;

  // Validate presence of path query param; without a specific route path, revalidation cannot proceed
  if (!path || typeof path !== 'string') {
    return res.status(httpStatus.BAD_REQUEST).json({
      success: false,
      statusCode: httpStatus.BAD_REQUEST,
      message: 'Path parameter is required'
    });
  }

  // Asynchronously trigger revalidation on frontend and Cloudflare purge
  triggerOnDemandRevalidation({
    paths: [path],
    source: 'revalidate-api-controller',
  }).catch((err) => console.error('[Revalidate Controller Error]', err));

  // Acknowledge successful revalidation trigger to caller
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: `Path ${path} revalidation triggered`,
    data: { path, revalidated: true }
  });
};

export const RevalidateController = { revalidatePath };