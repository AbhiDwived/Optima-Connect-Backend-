import { IBanner } from './banner.interface';
import { Banner } from './banner.model';
import { memoryCache } from '../../utils/memoryCache';

// Inserts a new banner record into MongoDB with default title
const createBanner = async (payload: Partial<IBanner>): Promise<IBanner> => {
  const result = await Banner.create({ title: '', ...payload });
  memoryCache.deleteByPrefix('banners:');
  return result;
};

// Retrieves all banners sorted by highest priority and newest first using .lean() for speed
const getAllBanners = async (type?: string): Promise<IBanner[]> => {
  const filter = type ? { type } : {};
  const result = await Banner.find(filter).sort({ priority: -1, createdAt: -1 }).lean();
  return result as IBanner[];
};

// Retrieves the single top active banner for a placement type, sorted by priority
const getActiveBanner = async (type?: string): Promise<IBanner | null> => {
  const filter = type ? { isActive: true, type } : { isActive: true };
  const result = await Banner.findOne(filter).sort({ priority: -1, createdAt: -1 }).lean();
  return result as IBanner | null;
};

// Retrieves all active banners sorted by highest priority first
const getActiveBanners = async (type?: string): Promise<IBanner[]> => {
  const cacheKey = `banners:active:${type || 'all'}`;
  const cached = memoryCache.get<IBanner[]>(cacheKey);
  if (cached) return cached;

  const filter = type ? { isActive: true, type } : { isActive: true };
  const result = await Banner.find(filter).sort({ priority: -1, createdAt: -1 }).lean();
  memoryCache.set(cacheKey, result as IBanner[], 180);
  return result as IBanner[];
};

// Finds a banner by 24-char ObjectId, or searches by regex match across buttonLink, title, category, or seller
const getBannerByIdOrSlug = async (idOrSlug: string): Promise<IBanner | null> => {
  let banner: IBanner | null = null;
  if (idOrSlug.match(/^[0-9a-fA-F]{24}$/)) {
    banner = (await Banner.findById(idOrSlug).lean()) as IBanner | null;
  }
  if (!banner) {
    banner = (await Banner.findOne({
      $or: [
        { buttonLink: { $regex: new RegExp(idOrSlug, 'i') } },
        { title: { $regex: new RegExp(`^${idOrSlug}$`, 'i') } },
        { categoryId: idOrSlug },
        { brandId: idOrSlug },
        { brandSlug: idOrSlug },
        { sellerId: idOrSlug }
      ]
    }).lean()) as IBanner | null;
  }
  return banner;
};

// Validates 24-character ObjectId format before updating to prevent database CastErrors
const updateBanner = async (id: string, payload: Partial<IBanner>): Promise<IBanner | null> => {
  if (!id.match(/^[0-9a-fA-F]{24}$/)) {
    return null;
  }
  const result = await Banner.findByIdAndUpdate(id, payload, { new: true });
  memoryCache.deleteByPrefix('banners:');
  return result;
};

// Validates 24-character ObjectId format before deleting to prevent database CastErrors
const deleteBanner = async (id: string): Promise<IBanner | null> => {
  if (!id.match(/^[0-9a-fA-F]{24}$/)) {
    return null;
  }
  const result = await Banner.findByIdAndDelete(id);
  memoryCache.deleteByPrefix('banners:');
  return result;
};

// Validates ID, retrieves the banner, and inverts its isActive boolean status
const toggleBannerStatus = async (id: string): Promise<IBanner | null> => {
  if (!id.match(/^[0-9a-fA-F]{24}$/)) {
    return null;
  }
  const banner = await Banner.findById(id);
  if (!banner) return null;
  
  const result = await Banner.findByIdAndUpdate(
    id,
    { isActive: !banner.isActive },
    { new: true }
  );
  memoryCache.deleteByPrefix('banners:');
  return result;
};

export const BannerService = {
  createBanner,
  getAllBanners,
  getActiveBanner,
  getActiveBanners,
  getBannerByIdOrSlug,
  updateBanner,
  deleteBanner,
  toggleBannerStatus,
};