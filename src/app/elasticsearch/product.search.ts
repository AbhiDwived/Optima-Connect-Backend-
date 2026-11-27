
import { getEsClient, PRODUCT_INDEX, EsErrorLike } from './client';
import type { estypes } from '@elastic/elasticsearch';
import logger from '../utils/logger';

export type IndexableProduct = {
	_id: string;
	name: string;
	description?: string;
	sku?: string;
	brand?: string;
	tags?: string[];
	category?: string;
	status?: string;
	isDeleted?: boolean;
	sellerEmail?: string;
	sellerId?: string;
	price?: number;
	createdAt?: Date;
};

/** Minimal shape of a product document (mongoose doc or lean object) needed for indexing. */
export type ProductIndexSource = {
	_id: unknown;
	name?: string;
	description?: string;
	sku?: string;
	brand?: string;
	tags?: string[];
	category?: string;
	status?: string;
	isDeleted?: boolean;
	sellerEmail?: string;
	sellerId?: unknown;
	price?: number;
	createdAt?: Date;
};

function toEsDoc(product: ProductIndexSource): IndexableProduct {
	return {
		_id: String(product._id),
		name: product.name || '',
		description: product.description || '',
		sku: product.sku || '',
		brand: product.brand || '',
		tags: Array.isArray(product.tags) ? product.tags : [],
		category: product.category || '',
		status: product.status || 'draft',
		isDeleted: Boolean(product.isDeleted),
		sellerEmail: (product.sellerEmail || '').toLowerCase(),
		sellerId: product.sellerId ? String(product.sellerId) : undefined,
		price: typeof product.price === 'number' ? product.price : undefined,
		createdAt: product.createdAt,
	};
}

export async function indexProduct(product: ProductIndexSource): Promise<void> {
	const client = getEsClient();
	if (!client) return;

	const { _id, ...doc } = toEsDoc(product);
	await client.index({ index: PRODUCT_INDEX, id: _id, document: doc });
}

export async function removeProductFromIndex(productId: string): Promise<void> {
	const client = getEsClient();
	if (!client) return;
	try {
		await client.delete({ index: PRODUCT_INDEX, id: String(productId) });
	} catch (err: unknown) {

		const esErr = err as EsErrorLike | undefined;

		if (esErr?.meta?.statusCode !== 404) throw err;
	}
}

export async function bulkIndexProducts(products: ProductIndexSource[]): Promise<{ indexed: number; errors: number }> {
	const client = getEsClient();
	if (!client || products.length === 0) return { indexed: 0, errors: 0 };

	const operations = products.flatMap((p) => {

		const { _id, ...doc } = toEsDoc(p);
		return [{ index: { _index: PRODUCT_INDEX, _id } }, doc];
	});

	const result = await client.bulk({ refresh: false, operations });
	const errors = result.items.filter((item) => item.index?.error).length;
	return { indexed: products.length - errors, errors };
}

export type ProductSearchFilters = {
	statusIn?: string[];
	sellerEmail?: string;
	excludeDeleted?: boolean; 
	category?: string;
	brand?: string[];
	minPrice?: number;
	maxPrice?: number;
};

export type ProductSearchResult = { ids: string[]; total: number };

export async function searchProductIds(
	query: string,
	filters: ProductSearchFilters = {},
	limit: number = 500
): Promise<ProductSearchResult | null> {
	const client = getEsClient();
	if (!client) return null;

	const filterClauses: estypes.QueryDslQueryContainer[] = [];
	if (filters.statusIn?.length) filterClauses.push({ terms: { status: filters.statusIn } });
	if (filters.sellerEmail) filterClauses.push({ term: { sellerEmail: filters.sellerEmail.toLowerCase() } });
	if (filters.excludeDeleted !== false) filterClauses.push({ term: { isDeleted: false } });
	if (filters.category) filterClauses.push({ term: { category: filters.category } });
	if (filters.brand?.length) filterClauses.push({ terms: { 'brand.keyword': filters.brand } });
	if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
		filterClauses.push({
			range: {
				price: {
					...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
					...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
				},
			},
		});
	}

	try {
		const response = await client.search({
			index: PRODUCT_INDEX,
			size: limit,
			_source: false,
			query: {
				bool: {
					must: [
						{
							multi_match: {
								query,
								type: 'best_fields',
								fields: [
									'name^4',
									'name._2gram^3',
									'name._3gram^3',
									'sku^3',
									'sku.code^3',
									'brand.keyword^2',
									'brand^2',
									'tags^2',
									'category^1.5',
									'description',
								],
								fuzziness: 'AUTO',
								prefix_length: 2,

								minimum_should_match: '70%',
							},
						},
					],
					filter: filterClauses,
				},
			},
		});

		const hits = response.hits.hits;
		const totalRaw = response.hits.total;
		const total = typeof totalRaw === 'object' ? totalRaw.value : totalRaw || 0;
		return { ids: hits.map((h) => h._id as string), total };
	} catch (err) {
		logger.warn(
			'⚠️  Elasticsearch: product search query failed — falling back to MongoDB:',
			err instanceof Error ? err.message : err
		);
		return null;
	}
}

export async function suggestProductIds(query: string, limit: number = 10): Promise<string[] | null> {
	const client = getEsClient();
	if (!client) return null;

	try {
		const response = await client.search({
			index: PRODUCT_INDEX,
			size: limit,
			_source: false,
			query: {
				bool: {
					must: [
						{
							multi_match: {
								query,
								type: 'bool_prefix',
								fields: ['name', 'name._2gram', 'name._3gram', 'sku', 'sku._2gram', 'sku._3gram'],
							},
						},
					],
					filter: [{ term: { status: 'active' } }, { term: { isDeleted: false } }],
				},
			},
		});

		return response.hits.hits.map((h) => h._id as string);
	} catch (err) {
		logger.warn(
			'⚠️  Elasticsearch: suggestion query failed — falling back to MongoDB:',
			err instanceof Error ? err.message : err
		);
		return null;
	}
}
