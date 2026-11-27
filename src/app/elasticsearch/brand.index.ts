
import { getEsClient, BRAND_INDEX } from './client';
import logger from '../utils/logger';

export const BRAND_INDEX_BODY = {
	mappings: {
		properties: {
			name: { type: 'search_as_you_type' },
			slug: { type: 'keyword' },
			description: { type: 'text' },
			logo: { type: 'keyword', index: false },
			status: { type: 'keyword' },
			createdAt: { type: 'date' },
		},
	},
} as const;

export async function ensureBrandIndex(): Promise<void> {
	const client = getEsClient();
	if (!client) return;

	try {
		const exists = await client.indices.exists({ index: BRAND_INDEX });
		if (!exists) {
			await client.indices.create({ index: BRAND_INDEX, ...BRAND_INDEX_BODY });
			logger.info(`✅ Created Elasticsearch index "${BRAND_INDEX}"`);
		}
	} catch (err) {
		logger.warn(
			'⚠️  Elasticsearch: failed to ensure brand index exists:',
			err instanceof Error ? err.message : err
		);
	}
}
