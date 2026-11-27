
import { getEsClient, SELLER_INDEX } from './client';
import logger from '../utils/logger';

export const SELLER_INDEX_BODY = {
	mappings: {
		properties: {
			userEmail: { type: 'keyword' },
			brandName: { type: 'search_as_you_type' },
			brandSlug: { type: 'keyword' },
			brandDescription: { type: 'text' },
			city: { type: 'keyword' },
			state: { type: 'keyword' },
			verified: { type: 'boolean' },
			rating: { type: 'float' },
			createdAt: { type: 'date' },
		},
	},
} as const;

export async function ensureSellerIndex(): Promise<void> {
	const client = getEsClient();
	if (!client) return;

	try {
		const exists = await client.indices.exists({ index: SELLER_INDEX });
		if (!exists) {
			await client.indices.create({ index: SELLER_INDEX, ...SELLER_INDEX_BODY });
			logger.info(`✅ Created Elasticsearch index "${SELLER_INDEX}"`);
		}
	} catch (err) {
		logger.warn(
			'⚠️  Elasticsearch: failed to ensure seller index exists — seller search will run on the MongoDB fallback:',
			err instanceof Error ? err.message : err
		);
	}
}
