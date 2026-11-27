import { Request, Response } from 'express';
import httpStatus from 'http-status';
import {
  reindexAll,
  reindexProducts,
  reindexCategories,
  reindexBrands,
  reindexSellers,
} from '../../elasticsearch/reindex.service';
import logger from '../../utils/logger';

const REVALIDATION_SECRET =
  process.env.REVALIDATION_SECRET || 'optima-connect-revalidate-secret-2026';

const triggerReindex = async (req: Request, res: Response) => {
  const secretHeader = req.headers['x-revalidation-secret'] || req.headers.authorization?.replace(/^Bearer\s+/i, '');
  const secret = req.body?.secret || req.query?.secret || secretHeader;

  // Verify secret token or logged-in admin
  const user = (req as any).user;
  const isAdmin = user && (user.role === 'admin' || user.role === 'superAdmin');

  if (!isAdmin && secret !== REVALIDATION_SECRET) {
    return res.status(httpStatus.UNAUTHORIZED).json({
      success: false,
      statusCode: httpStatus.UNAUTHORIZED,
      message: 'Unauthorized: Valid secret or admin credentials required to trigger reindexing.',
    });
  }

  const fresh = req.body?.fresh === true || req.query?.fresh === 'true';
  const entity = (req.body?.entity || req.query?.entity || 'all').toString().toLowerCase();
  const nodeUrl = req.body?.nodeUrl || req.query?.nodeUrl;
  const batchSize = req.body?.batchSize ? Number(req.body.batchSize) : undefined;

  const options = { fresh, batchSize, nodeUrl };

  logger.info(`📡 [API] Reindex requested for entity="${entity}", fresh=${fresh}, nodeUrl=${nodeUrl || 'auto'}`);

  try {
    let result: any;
    switch (entity) {
      case 'products':
        result = [await reindexProducts(options)];
        break;
      case 'categories':
        result = [await reindexCategories(options)];
        break;
      case 'brands':
        result = [await reindexBrands(options)];
        break;
      case 'sellers':
        result = [await reindexSellers(options)];
        break;
      case 'all':
      default:
        result = await reindexAll(options);
        break;
    }

    const totalIndexed = result.reduce((acc: number, r: any) => acc + r.indexed, 0);
    const totalErrors = result.reduce((acc: number, r: any) => acc + r.errors, 0);

    return res.status(httpStatus.OK).json({
      success: totalErrors === 0,
      statusCode: httpStatus.OK,
      message: `Elasticsearch reindexing completed: ${totalIndexed} indexed, ${totalErrors} errors.`,
      data: {
        entity,
        fresh,
        summary: result,
      },
    });
  } catch (err: any) {
    logger.error('❌ [API] Elasticsearch reindex failed:', err);
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
      success: false,
      statusCode: httpStatus.INTERNAL_SERVER_ERROR,
      message: err?.message || 'Failed to execute Elasticsearch reindexing',
    });
  }
};

export const ElasticsearchController = { triggerReindex };

