
import { getEsClient, BRAND_INDEX, EsErrorLike } from './client';
import logger from '../utils/logger';

export type IndexableBrand = {
	_id: string;
	name: string;
	slug: string;
	description?: string;
	logo?: string;
	status?: string;
	createdAt?: Date;
};

/** Minimal shape of a brand document (mongoose doc or lean object) needed for indexing. */
export type BrandIndexSource = {
	_id: unknown;
	name?: string;
	slug?: string;
	description?: string;
	logo?: string;
	status?: string;
	createdAt?: Date;
};

function toEsDoc(brand: BrandIndexSource): IndexableBrand {
	return {
		_id: String(brand._id),
		name: brand.name || '',
		slug: brand.slug || '',
		description: brand.description || '',
		logo: brand.logo || '',
		status: brand.status || 'active',
		createdAt: brand.createdAt,
	};
}

export async function indexBrand(brand: BrandIndexSource): Promise<void> {
	const client = getEsClient();
	if (!client) return;
	const { _id, ...doc } = toEsDoc(brand);
	try {
		await client.index({
			index: BRAND_INDEX,
			id: _id,
			document: doc,
		});
	} catch (err) {
		logger.warn(`⚠️  Elasticsearch: failed to index brand ${_id}:`, err instanceof Error ? err.message : err);
	}
}

export async function deleteBrandFromIndex(brandId: string): Promise<void> {
	const client = getEsClient();
	if (!client) return;
	try {
		await client.delete({
			index: BRAND_INDEX,
			id: String(brandId),
		});
	} catch (err: unknown) {
		const esErr = err as EsErrorLike | undefined;
		if (esErr?.meta?.statusCode === 404 || esErr?.statusCode === 404) return;
		logger.warn(`⚠️  Elasticsearch: failed to delete brand ${brandId}:`, err instanceof Error ? err.message : err);
	}
}

export async function bulkIndexBrands(brands: BrandIndexSource[]): Promise<{ indexed: number; errors: number }> {
	const client = getEsClient();
	if (!client || !brands.length) return { indexed: 0, errors: 0 };

	const operations = brands.flatMap((b) => {
		const { _id, ...doc } = toEsDoc(b);
		return [{ index: { _index: BRAND_INDEX, _id } }, doc];
	});

	try {
		const response = await client.bulk({ operations });
		let errors = 0;
		if (response.errors) {
			for (const item of response.items) {
				const op = item.index || item.create || item.update || item.delete;
				if (op && op.error) {
					errors += 1;
					logger.warn(`⚠️  Elasticsearch bulk brand error on ${op._id}:`, op.error);
				}
			}
		}
		return { indexed: brands.length - errors, errors };
	} catch (err) {
		logger.warn('⚠️  Elasticsearch bulk brand index failed:', err instanceof Error ? err.message : err);
		return { indexed: 0, errors: brands.length };
	}
}

export async function searchBrandIds(
	searchTerm: string,
	limit: number = 20
): Promise<{ ids: string[]; total: number } | null> {
	const client = getEsClient();
	if (!client) return null;

	const trimmed = searchTerm.trim();
	if (!trimmed) return { ids: [], total: 0 };

	try {
		const response = await client.search<{ name: string; slug: string }>({
			index: BRAND_INDEX,
			size: Math.min(100, Math.max(1, limit)),
			query: {
				bool: {
					must: [
						{
							multi_match: {
								query: trimmed,
								type: 'bool_prefix',
								fields: ['name', 'name._2gram', 'name._3gram', 'slug', 'description'],
								fuzziness: 'AUTO',
							},
						},
					],
					filter: [{ term: { status: 'active' } }],
				},
			},
		});

		const hits = response.hits.hits || [];
		const total = typeof response.hits.total === 'number' ? response.hits.total : response.hits.total?.value || 0;
		return {
			ids: hits.map((h) => h._id as string),
			total,
		};
	} catch (err) {
		logger.warn('⚠️  Elasticsearch brand search failed:', err instanceof Error ? err.message : err);
		return null;
	}
}
