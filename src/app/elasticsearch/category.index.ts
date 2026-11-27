
import { getEsClient, CATEGORY_INDEX } from './client';
import logger from '../utils/logger';

export const CATEGORY_INDEX_BODY = {
	mappings: {
		properties: {
			name: { type: 'search_as_you_type' },
			slug: { type: 'keyword' },
			description: { type: 'text' },
			status: { type: 'keyword' },
			isFeatured: { type: 'boolean' },
			hsnCode: { type: 'keyword' },
			createdAt: { type: 'date' },
		},
	},
} as const;

export async function ensureCategoryIndex(): Promise<void> {
	const client = getEsClient();
	if (!client) return;

	try {
		const exists = await client.indices.exists({ index: CATEGORY_INDEX });
		if (!exists) {
			await client.indices.create({ index: CATEGORY_INDEX, ...CATEGORY_INDEX_BODY });
			logger.info(`✅ Created Elasticsearch index "${CATEGORY_INDEX}"`);
		}
	} catch (err) {
		logger.warn(
			'⚠️  Elasticsearch: failed to ensure category index exists — category search will run on the MongoDB fallback:',
			err instanceof Error ? err.message : err
		);
	}
}
