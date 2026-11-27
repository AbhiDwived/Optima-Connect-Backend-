
import { getEsClient, CATEGORY_INDEX, EsErrorLike } from './client';
import logger from '../utils/logger';

export type IndexableCategory = {
	_id: string;
	name: string;
	slug: string;
	description?: string;
	status?: string;
	isFeatured?: boolean;
	hsnCode?: string;
	createdAt?: Date;
};

/** Minimal shape of a category document (mongoose doc or lean object) needed for indexing. */
export type CategoryIndexSource = {
	_id: unknown;
	name?: string;
	slug?: string;
	description?: string;
	status?: string;
	isFeatured?: boolean;
	hsnCode?: string;
	createdAt?: Date;
};

function toEsDoc(category: CategoryIndexSource): IndexableCategory {
	return {
		_id: String(category._id),
		name: category.name || '',
		slug: category.slug || '',
		description: category.description || '',
		status: category.status || 'active',
		isFeatured: Boolean(category.isFeatured),
		hsnCode: category.hsnCode || '',
		createdAt: category.createdAt,
	};
}

export async function indexCategory(category: CategoryIndexSource): Promise<void> {
	const client = getEsClient();
	if (!client) return;
	const { _id, ...doc } = toEsDoc(category);
	await client.index({ index: CATEGORY_INDEX, id: _id, document: doc });
}

export async function removeCategoryFromIndex(categoryId: string): Promise<void> {
	const client = getEsClient();
	if (!client) return;
	try {
		await client.delete({ index: CATEGORY_INDEX, id: String(categoryId) });
	} catch (err: unknown) {

		const esErr = err as EsErrorLike | undefined;

		if (esErr?.meta?.statusCode !== 404) throw err;
	}
}

export async function bulkIndexCategories(categories: CategoryIndexSource[]): Promise<{ indexed: number; errors: number }> {
	const client = getEsClient();
	if (!client || categories.length === 0) return { indexed: 0, errors: 0 };

	const operations = categories.flatMap((c) => {
		const { _id, ...doc } = toEsDoc(c);
		return [{ index: { _index: CATEGORY_INDEX, _id } }, doc];
	});

	const result = await client.bulk({ refresh: false, operations });
	const errors = result.items.filter((item) => item.index?.error).length;
	return { indexed: categories.length - errors, errors };
}

export async function searchCategoryIds(
	query: string,
	limit: number = 50
): Promise<{ ids: string[]; total: number } | null> {
	const client = getEsClient();
	if (!client) return null;

	try {
		const response = await client.search({
			index: CATEGORY_INDEX,
			size: limit,
			_source: false,
			query: {
				bool: {
					must: [
						{
							multi_match: {
								query,
								type: 'best_fields',
								fields: ['name^3', 'name._2gram^2', 'name._3gram^2', 'description'],
								fuzziness: 'AUTO',
								prefix_length: 2,
							},
						},
					],
					filter: [{ term: { status: 'active' } }],
				},
			},
		});

		const hits = response.hits.hits;
		const totalRaw = response.hits.total;
		const total = typeof totalRaw === 'object' ? totalRaw.value : totalRaw || 0;
		return { ids: hits.map((h) => h._id as string), total };
	} catch (err) {
		logger.warn(
			'⚠️  Elasticsearch: category search query failed — falling back to MongoDB:',
			err instanceof Error ? err.message : err
		);
		return null;
	}
}
