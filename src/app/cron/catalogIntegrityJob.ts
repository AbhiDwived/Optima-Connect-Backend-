import cron from 'node-cron';
import { ProductService } from '../modules/product/product.service';
import logger from '../utils/logger';

export const startCatalogIntegrityJob = (): void => {
	cron.schedule('0 2 * * *', async () => {
		try {
			logger.info('🔍 Starting Daily Catalog Integrity Audit Job...');
			const result = await ProductService.auditCatalogIntegrityFromDb();

			if (result.totalIssues > 0) {
				logger.warn(
					`⚠️  Catalog Integrity Audit: Found ${result.totalIssues} issue(s) across ${result.totalScanned} products.`,
					result.issueBreakdown
				);
			} else {
				logger.info(`✅ Catalog Integrity Audit passed: All ${result.totalScanned} products are valid.`);
			}
		} catch (err) {
			logger.error('❌ Catalog Integrity Audit Job failed:', err instanceof Error ? err.message : err);
		}
	});
};
