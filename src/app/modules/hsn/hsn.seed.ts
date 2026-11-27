import { HSN } from './hsn.model';
import logger from '../../utils/logger';

/**
 * Standard seed dataset of common Indian commercial goods HSN codes and statutory GST rates.
 */
const HSN_DATA = [
  { hsnCode: '6203', description: 'Men\'s suits, ensembles, jackets, blazers, trousers', gstRate: 12, category: 'Clothing' },
  { hsnCode: '6204', description: 'Women\'s suits, ensembles, jackets, blazers, dresses, skirts', gstRate: 12, category: 'Clothing' },
  { hsnCode: '6109', description: 'T-shirts, singlets and other vests, knitted or crocheted', gstRate: 12, category: 'Clothing' },
  { hsnCode: '6402', description: 'Other footwear with outer soles and uppers of rubber or plastics', gstRate: 18, category: 'Footwear' },
  { hsnCode: '8517', description: 'Telephone sets, including smartphones', gstRate: 18, category: 'Electronics' },
  { hsnCode: '8471', description: 'Automatic data processing machines and units thereof', gstRate: 18, category: 'Electronics' },
  { hsnCode: '3304', description: 'Beauty or make-up preparations and preparations for the care of the skin', gstRate: 18, category: 'Cosmetics' },
  { hsnCode: '1905', description: 'Bread, pastry, cakes, biscuits and other bakers\' wares', gstRate: 18, category: 'Food' },
  { hsnCode: '9403', description: 'Other furniture and parts thereof', gstRate: 18, category: 'Furniture' },
  { hsnCode: '6302', description: 'Bed linen, table linen, toilet linen and kitchen linen', gstRate: 5, category: 'Home & Living' }
];

/**
 * Idempotent database seeding function for HSN codes.
 * Runs on application startup; if HSN codes already exist, skips insertion.
 */
export const seedHSNCodes = async () => {
  try {
    const existingCount = await HSN.countDocuments();
    if (existingCount > 0) {
      logger.info('HSN codes already seeded');
      return;
    }
    
    await HSN.insertMany(HSN_DATA);
    logger.info('✅ HSN codes seeded successfully');
  } catch (error) {
    logger.error('❌ Error seeding HSN codes:', error);
  }
};