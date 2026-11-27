import express from 'express';
import { ElasticsearchController } from './elasticsearch.controller';

const router = express.Router();

/**
 * Route: POST /api/v1/elasticsearch/reindex
 * Description: Triggers complete backfill / reindexing from MongoDB into Elasticsearch.
 * Query / Body parameters:
 *   - secret: string (matches REVALIDATION_SECRET or Bearer token)
 *   - fresh: boolean (if true, deletes and recreates indices before indexing)
 *   - entity: 'all' | 'products' | 'categories' | 'brands' | 'sellers' (default 'all')
 */
router.post('/reindex', ElasticsearchController.triggerReindex);

export const ElasticsearchRoutes = router;

