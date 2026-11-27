
import { Client } from '@elastic/elasticsearch';
import logger from '../utils/logger';

let client: Client | null = null;
let attemptedInit = false;

export function buildClientForNode(nodeUrl: string): Client {
	const apiKey = process.env.ELASTICSEARCH_API_KEY;
	const username = process.env.ELASTICSEARCH_USERNAME;
	const password = process.env.ELASTICSEARCH_PASSWORD;

	return new Client({
		node: nodeUrl,
		auth: apiKey
			? { apiKey }
			: username && password
				? { username, password }
				: undefined,
		requestTimeout: 4000,
		maxRetries: 1,
	});
}

function buildClient(): Client | null {
	const node = process.env.ELASTICSEARCH_NODE;
	if (!node) return null;
	return buildClientForNode(node);
}

export function setEsClient(newClient: Client): void {
	client = newClient;
	attemptedInit = true;
}

export function isElasticsearchEnabled(): boolean {
	return Boolean(process.env.ELASTICSEARCH_NODE);
}

async function probeAndSetFallback() {
	const candidates = [
		'http://elasticsearch:9200',
		'http://dokploy-elasticsearch:9200',
		'http://127.0.0.1:9200',
		'http://localhost:9200',
		'http://host.docker.internal:9200',
	];
	for (const candidate of candidates) {
		if (candidate === process.env.ELASTICSEARCH_NODE) continue;
		try {
			const candidateClient = buildClientForNode(candidate);
			await candidateClient.ping();
			client = candidateClient;
			logger.info(`✅ Elasticsearch connected via fallback node: ${candidate}`);
			return;
		} catch {
			// continue probing
		}
	}
	logger.warn('⚠️  All Elasticsearch candidate nodes failed. Search will run on MongoDB fallback.');
}

export function getEsClient(): Client | null {
	if (!attemptedInit) {
		attemptedInit = true;
		client = buildClient();
		if (client) {
			client.ping().then(
				() => logger.info(`✅ Elasticsearch connected to ${process.env.ELASTICSEARCH_NODE}`),
				(err) => {
					logger.warn(
						`⚠️  Elasticsearch ping failed on ${process.env.ELASTICSEARCH_NODE} (${err instanceof Error ? err.message : err}), testing candidate fallback nodes...`
					);
					probeAndSetFallback();
				}
			);
		}
	}
	return client;
}

export const PRODUCT_INDEX = process.env.ELASTICSEARCH_PRODUCT_INDEX || 'optima_products';
export const CATEGORY_INDEX = process.env.ELASTICSEARCH_CATEGORY_INDEX || 'optima_categories';
export const SELLER_INDEX = process.env.ELASTICSEARCH_SELLER_INDEX || 'optima_sellers';
export const BRAND_INDEX = process.env.ELASTICSEARCH_BRAND_INDEX || 'optima_brands';

/** Shape of the status-code fields carried by Elasticsearch client errors. */
export type EsErrorLike = { statusCode?: number; meta?: { statusCode?: number } };
