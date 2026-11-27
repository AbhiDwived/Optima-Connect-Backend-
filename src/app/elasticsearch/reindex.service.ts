import {
  getEsClient,
  isElasticsearchEnabled,
  buildClientForNode,
  setEsClient,
  PRODUCT_INDEX,
  CATEGORY_INDEX,
  BRAND_INDEX,
  SELLER_INDEX,
} from './client';
import { PRODUCT_INDEX_BODY, ensureProductIndex } from './product.index';
import { CATEGORY_INDEX_BODY, ensureCategoryIndex } from './category.index';
import { BRAND_INDEX_BODY, ensureBrandIndex } from './brand.index';
import { SELLER_INDEX_BODY, ensureSellerIndex } from './seller.index';
import { bulkIndexProducts } from './product.search';
import { bulkIndexCategories } from './category.search';
import { bulkIndexBrands } from './brand.search';
import { bulkIndexSellers } from './seller.search';
import Product from '../modules/product/product.model';
import Category from '../modules/category/category.model';
import Brand from '../modules/brand/brand.model';
import { Seller } from '../modules/seller/seller.model';
import logger from '../utils/logger';

export interface EntityReindexResult {
  entity: string;
  index: string;
  total: number;
  indexed: number;
  errors: number;
  durationMs: number;
}

export interface ReindexAllOptions {
  fresh?: boolean;
  batchSize?: number;
  nodeUrl?: string;
}

let activeWorkingNode: string | null = null;

export async function findWorkingEsClient(overrideNode?: string): Promise<{ client: any; activeNode: string }> {
  const currentClient = getEsClient();
  if (currentClient && !overrideNode && activeWorkingNode) {
    try {
      await currentClient.ping();
      return { client: currentClient, activeNode: activeWorkingNode };
    } catch {
      // Re-probe candidates if previously working client failed
    }
  }

  const candidateNodes: string[] = [];
  if (overrideNode) candidateNodes.push(overrideNode);
  if (process.env.ELASTICSEARCH_NODE) candidateNodes.push(process.env.ELASTICSEARCH_NODE);
  candidateNodes.push('http://elasticsearch:9200');
  candidateNodes.push('http://dokploy-elasticsearch:9200');
  candidateNodes.push('http://127.0.0.1:9200');
  candidateNodes.push('http://localhost:9200');
  candidateNodes.push('http://host.docker.internal:9200');

  const uniqueNodes = Array.from(new Set(candidateNodes.filter(Boolean)));
  const attempts: { node: string; error: string }[] = [];

  for (const node of uniqueNodes) {
    try {
      const c = buildClientForNode(node);
      await c.ping();
      logger.info(`✅ Elasticsearch connected via ${node}`);
      setEsClient(c);
      activeWorkingNode = node;
      return { client: c, activeNode: node };
    } catch (err: any) {
      attempts.push({ node, error: err?.message || String(err) });
    }
  }

  throw new Error(
    `Elasticsearch is unreachable. Tested candidates:\n${attempts
      .map((a) => ` - ${a.node}: ${a.error}`)
      .join('\n')}`
  );
}

async function prepareIndex(indexName: string, body: any, fresh?: boolean): Promise<void> {
  const client = getEsClient();
  if (!client) throw new Error('Elasticsearch client not initialized');

  const exists = await client.indices.exists({ index: indexName });
  if (exists && fresh) {
    logger.info(`🗑️  [${indexName}] Deleting existing index (--fresh)...`);
    await client.indices.delete({ index: indexName });
    await client.indices.create({ index: indexName, ...body });
    logger.info(`✅ [${indexName}] Re-created fresh index.`);
  } else if (!exists) {
    await client.indices.create({ index: indexName, ...body });
    logger.info(`✅ [${indexName}] Created index.`);
  }
}

export async function reindexCategories(options: ReindexAllOptions = {}): Promise<EntityReindexResult> {
  await findWorkingEsClient(options.nodeUrl);
  const start = Date.now();
  const fresh = Boolean(options.fresh);
  const batchSize = options.batchSize || 500;

  logger.info(`🔄 [Categories] Starting reindex (fresh=${fresh}, batchSize=${batchSize})...`);
  await prepareIndex(CATEGORY_INDEX, CATEGORY_INDEX_BODY, fresh);

  const total = await Category.countDocuments({});
  let processed = 0;
  let indexed = 0;
  let errors = 0;

  const cursor = Category.find({}).lean().cursor();
  let batch: any[] = [];

  for await (const doc of cursor) {
    batch.push(doc);
    if (batch.length >= batchSize) {
      const res = await bulkIndexCategories(batch);
      indexed += res.indexed;
      errors += res.errors;
      processed += batch.length;
      logger.info(`  ...Categories: ${processed}/${total} processed (${indexed} indexed, ${errors} errors)`);
      batch = [];
    }
  }

  if (batch.length > 0) {
    const res = await bulkIndexCategories(batch);
    indexed += res.indexed;
    errors += res.errors;
    processed += batch.length;
  }

  const durationMs = Date.now() - start;
  logger.info(`✅ [Categories] Done: ${indexed} indexed, ${errors} errors in ${(durationMs / 1000).toFixed(2)}s`);

  return {
    entity: 'categories',
    index: CATEGORY_INDEX,
    total,
    indexed,
    errors,
    durationMs,
  };
}

export async function reindexBrands(options: ReindexAllOptions = {}): Promise<EntityReindexResult> {
  await findWorkingEsClient(options.nodeUrl);
  const start = Date.now();
  const fresh = Boolean(options.fresh);
  const batchSize = options.batchSize || 500;

  logger.info(`🔄 [Brands] Starting reindex (fresh=${fresh}, batchSize=${batchSize})...`);
  await prepareIndex(BRAND_INDEX, BRAND_INDEX_BODY, fresh);

  const total = await Brand.countDocuments({});
  let processed = 0;
  let indexed = 0;
  let errors = 0;

  const cursor = Brand.find({}).lean().cursor();
  let batch: any[] = [];

  for await (const doc of cursor) {
    batch.push(doc);
    if (batch.length >= batchSize) {
      const res = await bulkIndexBrands(batch);
      indexed += res.indexed;
      errors += res.errors;
      processed += batch.length;
      logger.info(`  ...Brands: ${processed}/${total} processed (${indexed} indexed, ${errors} errors)`);
      batch = [];
    }
  }

  if (batch.length > 0) {
    const res = await bulkIndexBrands(batch);
    indexed += res.indexed;
    errors += res.errors;
    processed += batch.length;
  }

  const durationMs = Date.now() - start;
  logger.info(`✅ [Brands] Done: ${indexed} indexed, ${errors} errors in ${(durationMs / 1000).toFixed(2)}s`);

  return {
    entity: 'brands',
    index: BRAND_INDEX,
    total,
    indexed,
    errors,
    durationMs,
  };
}

export async function reindexSellers(options: ReindexAllOptions = {}): Promise<EntityReindexResult> {
  await findWorkingEsClient(options.nodeUrl);
  const start = Date.now();
  const fresh = Boolean(options.fresh);
  const batchSize = options.batchSize || 500;

  logger.info(`🔄 [Sellers] Starting reindex (fresh=${fresh}, batchSize=${batchSize})...`);
  await prepareIndex(SELLER_INDEX, SELLER_INDEX_BODY, fresh);

  const total = await Seller.countDocuments({});
  let processed = 0;
  let indexed = 0;
  let errors = 0;

  const cursor = Seller.find({}).lean().cursor();
  let batch: any[] = [];

  for await (const doc of cursor) {
    batch.push(doc);
    if (batch.length >= batchSize) {
      const res = await bulkIndexSellers(batch);
      indexed += res.indexed;
      errors += res.errors;
      processed += batch.length;
      logger.info(`  ...Sellers: ${processed}/${total} processed (${indexed} indexed, ${errors} errors)`);
      batch = [];
    }
  }

  if (batch.length > 0) {
    const res = await bulkIndexSellers(batch);
    indexed += res.indexed;
    errors += res.errors;
    processed += batch.length;
  }

  const durationMs = Date.now() - start;
  logger.info(`✅ [Sellers] Done: ${indexed} indexed, ${errors} errors in ${(durationMs / 1000).toFixed(2)}s`);

  return {
    entity: 'sellers',
    index: SELLER_INDEX,
    total,
    indexed,
    errors,
    durationMs,
  };
}

export async function reindexProducts(options: ReindexAllOptions = {}): Promise<EntityReindexResult> {
  await findWorkingEsClient(options.nodeUrl);
  const start = Date.now();
  const fresh = Boolean(options.fresh);
  const batchSize = options.batchSize || 500;

  logger.info(`🔄 [Products] Starting reindex (fresh=${fresh}, batchSize=${batchSize})...`);
  await prepareIndex(PRODUCT_INDEX, PRODUCT_INDEX_BODY, fresh);

  const total = await Product.countDocuments({});
  let processed = 0;
  let indexed = 0;
  let errors = 0;

  const cursor = Product.find({}).lean().cursor();
  let batch: any[] = [];

  for await (const doc of cursor) {
    batch.push(doc);
    if (batch.length >= batchSize) {
      const res = await bulkIndexProducts(batch);
      indexed += res.indexed;
      errors += res.errors;
      processed += batch.length;
      logger.info(`  ...Products: ${processed}/${total} processed (${indexed} indexed, ${errors} errors)`);
      batch = [];
    }
  }

  if (batch.length > 0) {
    const res = await bulkIndexProducts(batch);
    indexed += res.indexed;
    errors += res.errors;
    processed += batch.length;
  }

  const durationMs = Date.now() - start;
  logger.info(`✅ [Products] Done: ${indexed} indexed, ${errors} errors in ${(durationMs / 1000).toFixed(2)}s`);

  return {
    entity: 'products',
    index: PRODUCT_INDEX,
    total,
    indexed,
    errors,
    durationMs,
  };
}

export async function reindexAll(options: ReindexAllOptions = {}): Promise<EntityReindexResult[]> {
  const { activeNode } = await findWorkingEsClient(options.nodeUrl);
  logger.info(`🚀 [reindexAll] Connected to active node: ${activeNode}`);

  const results: EntityReindexResult[] = [];

  results.push(await reindexCategories(options));
  results.push(await reindexBrands(options));
  results.push(await reindexSellers(options));
  results.push(await reindexProducts(options));

  return results;
}

