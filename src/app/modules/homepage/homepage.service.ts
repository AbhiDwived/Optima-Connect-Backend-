import { BannerService } from '../banner/banner.service';
import { CategoryService } from '../category/category.service';
import { BrandService } from '../brand/brand.service';
import { ProductService } from '../product/product.service';
import { SellerService } from '../seller/seller.service';
import { BlogService } from '../blog/blog.service';
import { memoryCache } from '../../utils/memoryCache';

const CACHE_KEY = 'homepage:aggregated:data';
const CACHE_TTL_SECONDS = 60; // 1 minute in-memory cache

export const HomepageService = {
  getHomepageData: async (apiBase?: string) => {
    const base = (apiBase || process.env.API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
    const cacheKey = `${CACHE_KEY}:${base}`;
    const cached = memoryCache.get<any>(cacheKey);
    if (cached) {
      return cached;
    }

    // Default showcase category slugs rendered on homepage
    const showcaseSlugs = [
      'thermal-cameras',
      'spectrum-analyzers',
      'dc-electronic-loads',
      'oscilloscopes',
      'soldering-stations',
      'thickness-gauges',
    ];

    const [
      activeBanners,
      categoriesWithProducts,
      brandsWithProducts,
      newArrivals,
      featuredProducts,
      topSellers,
      blogResult,
      showcasesData,
    ] = await Promise.all([
      BannerService.getActiveBanners().catch(() => []),
      CategoryService.getCategoriesWithProducts().catch(() => ({ data: [] })),
      BrandService.getBrandsWithProducts().catch(() => ({ data: [] })),
      ProductService.getNewArrivals(12, true).catch(() => []),
      ProductService.getFeaturedProducts(12, true).catch(() => []),
      SellerService.getAllSellers({ compact: 'true', limit: 5 }).catch(() => []),
      BlogService.getPublishedBlogSummaries(undefined, 1, 4).catch(() => ({ blogs: [] })),
      Promise.all(
        showcaseSlugs.map(async (slug) => {
          try {
            const [productsResult, facets] = await Promise.all([
              ProductService.getProductsByCategoryPage(slug, 1, 12, 'price_desc'),
              ProductService.getCategoryFacets(slug),
            ]);
            return {
              categorySlug: slug,
              products: Array.isArray(productsResult?.products) ? productsResult.products : [],
              facets: facets || { brands: [] },
            };
          } catch {
            return { categorySlug: slug, products: [], facets: { brands: [] } };
          }
        })
      ),
    ]);

    const rawCategories = Array.isArray(categoriesWithProducts?.data) ? categoriesWithProducts.data : [];
    const sortedCategories = [...rawCategories]
      .sort((a, b) => {
        if (a.isFeatured && !b.isFeatured) return -1;
        if (!a.isFeatured && b.isFeatured) return 1;
        return (b.productCount || 0) - (a.productCount || 0);
      })
      .map((c) => ({
        _id: String(c._id),
        name: c.name,
        slug: c.slug,
        image: c.image,
        bannerImage: c.bannerImage,
        isFeatured: c.isFeatured,
        productCount: c.productCount,
      }));

    const rawBrands = (Array.isArray(brandsWithProducts?.data) ? brandsWithProducts.data : []).map((b: any) => ({
      _id: String(b._id),
      name: b.name,
      slug: b.slug,
      logo: b.logo,
      productCount: b.productCount,
    }));

    const blogs = Array.isArray(blogResult?.blogs) ? blogResult.blogs : [];

    const formattedTopSellers = Array.isArray(topSellers)
      ? topSellers.map((seller: any) => ({
          ...seller,
          brand: {
            ...seller.brand,
            logo: seller.brand?.logo?.startsWith('data:')
              ? `${base}/seller/media/${seller._id}/logo`
              : seller.brand?.logo,
            banner: seller.brand?.banner?.startsWith('data:')
              ? `${base}/seller/media/${seller._id}/banner`
              : seller.brand?.banner,
          },
        }))
      : [];

    const result = {
      banners: activeBanners,
      categories: sortedCategories,
      brands: rawBrands,
      newArrivals,
      featuredProducts,
      bestsellers: (featuredProducts || []).slice(0, 12),
      topSellers: formattedTopSellers,
      latestBlogs: blogs,
      categoryShowcases: showcasesData,
    };

    memoryCache.set(cacheKey, result, CACHE_TTL_SECONDS);
    return result;
  },
};
