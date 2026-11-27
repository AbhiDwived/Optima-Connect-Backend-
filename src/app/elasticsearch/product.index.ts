
import { getEsClient, PRODUCT_INDEX } from './client';
import logger from '../utils/logger';

export const PRODUCT_INDEX_BODY = {
	settings: {
		analysis: {
			analyzer: {
				code_analyzer: {
					type: 'custom',
					tokenizer: 'whitespace',
					filter: ['lowercase'],
				},
			},
		},
	},
	mappings: {
		properties: {
			name: { type: 'search_as_you_type' },
			sku: {
				type: 'search_as_you_type',
				fields: {
					code: { type: 'text', analyzer: 'code_analyzer' },
				},
			},
			description: { type: 'text' },
			brand: {
				type: 'text',
				fields: { keyword: { type: 'keyword' } },
			},
			tags: { type: 'text' },
			category: { type: 'keyword' },
			status: { type: 'keyword' },
			isDeleted: { type: 'boolean' },
			sellerEmail: { type: 'keyword' },
			sellerId: { type: 'keyword' },
			price: { type: 'float' },
			createdAt: { type: 'date' },
		},
	},
} as const;

export async function ensureProductIndex(): Promise<void> {
	const client = getEsClient();
	if (!client) return;

	try {
		const exists = await client.indices.exists({ index: PRODUCT_INDEX });
		if (!exists) {
			await client.indices.create({ index: PRODUCT_INDEX, ...PRODUCT_INDEX_BODY });
			logger.info(`✅ Created Elasticsearch index "${PRODUCT_INDEX}"`);
		}
	} catch (err) {
		logger.warn(
			'⚠️  Elasticsearch: failed to ensure product index exists — search will run on the MongoDB fallback:',
			err instanceof Error ? err.message : err
		);
	}
}
