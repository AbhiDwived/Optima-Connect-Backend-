
import { getEsClient, SELLER_INDEX, EsErrorLike } from './client';
import logger from '../utils/logger';

export type IndexableSeller = {
	_id: string;
	userEmail: string;
	brandName: string;
	brandSlug: string;
	brandDescription?: string;
	city?: string;
	state?: string;
	verified?: boolean;
	rating?: number;
	createdAt?: Date;
};

/** Minimal shape of a seller document (mongoose doc or lean object) needed for indexing. */
export type SellerIndexSource = {
	_id: unknown;
	userEmail?: string;
	brand?: {
		name?: string;
		slug?: string;
		description?: string;
		address?: { city?: string; state?: string };
		verified?: boolean;
		rating?: number;
	};
	createdAt?: Date;
};

function toEsDoc(seller: SellerIndexSource): IndexableSeller {
	return {
		_id: String(seller._id),
		userEmail: (seller.userEmail || '').toLowerCase(),
		brandName: seller.brand?.name || '',
		brandSlug: seller.brand?.slug || '',
		brandDescription: seller.brand?.description || '',
		city: seller.brand?.address?.city || '',
		state: seller.brand?.address?.state || '',
		verified: Boolean(seller.brand?.verified),
		rating: typeof seller.brand?.rating === 'number' ? seller.brand.rating : undefined,
		createdAt: seller.createdAt,
	};
}

export async function indexSeller(seller: SellerIndexSource): Promise<void> {
	const client = getEsClient();
	if (!client) return;
	const { _id, ...doc } = toEsDoc(seller);
	await client.index({ index: SELLER_INDEX, id: _id, document: doc });
}

export async function removeSellerFromIndex(sellerId: string): Promise<void> {
	const client = getEsClient();
	if (!client) return;
	try {
		await client.delete({ index: SELLER_INDEX, id: String(sellerId) });
	} catch (err: unknown) {
		const esErr = err as EsErrorLike | undefined;
		if (esErr?.meta?.statusCode !== 404) throw err;
	}
}

export async function bulkIndexSellers(sellers: SellerIndexSource[]): Promise<{ indexed: number; errors: number }> {
	const client = getEsClient();
	if (!client || sellers.length === 0) return { indexed: 0, errors: 0 };

	const operations = sellers.flatMap((s) => {
		const { _id, ...doc } = toEsDoc(s);
		return [{ index: { _index: SELLER_INDEX, _id } }, doc];
	});

	const result = await client.bulk({ refresh: false, operations });
	const errors = result.items.filter((item) => item.index?.error).length;
	return { indexed: sellers.length - errors, errors };
}

export async function searchSellerIds(
	query: string,
	limit: number = 50
): Promise<{ ids: string[]; total: number } | null> {
	const client = getEsClient();
	if (!client) return null;

	try {
		const response = await client.search({
			index: SELLER_INDEX,
			size: limit,
			_source: false,
			query: {
				bool: {
					must: [
						{
							multi_match: {
								query,
								type: 'best_fields',
								fields: ['brandName^3', 'brandName._2gram^2', 'brandName._3gram^2', 'brandDescription'],
								fuzziness: 'AUTO',
								prefix_length: 2,
							},
						},
					],
				},
			},
		});

		const hits = response.hits.hits;
		const totalRaw = response.hits.total;
		const total = typeof totalRaw === 'object' ? totalRaw.value : totalRaw || 0;
		return { ids: hits.map((h) => h._id as string), total };
	} catch (err) {
		logger.warn(
			'⚠️  Elasticsearch: seller search query failed — falling back to MongoDB:',
			err instanceof Error ? err.message : err
		);
		return null;
	}
}
