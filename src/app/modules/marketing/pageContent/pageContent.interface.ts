/**
 * Supported page layout archetypes for dynamic on-page content injection:
 * - 'category': Product catalog categories (e.g., /category/industrial-drills)
 * - 'stores': Storefront vendor pages (e.g., /stores/bosch)
 * - 'product': Individual product detail pages (e.g., /product/heavy-duty-lathe)
 * - 'brand': Dedicated brand showcase pages (e.g., /brand/3m)
 */
export type TPageContentType = 'category' | 'stores' | 'product' | 'brand';

/**
 * Publication lifecycle status for custom on-page SEO content.
 */
export type TPageContentStatus = 'Draft' | 'Published' | 'Review' | 'Archived';

/**
 * Interface representing a structured FAQ item embedded on the page.
 * These FAQs are rendered both as interactive accordions for users and as
 * FAQPage JSON-LD schema markup for Google rich snippets.
 */
export interface IPageFaqItem {
  /** Unique client/server identifier for the accordion item */
  id: string;
  /** Question prompt */
  question: string;
  /** Detailed HTML or plain-text answer */
  answer: string;
}

/**
 * Interface representing dynamic SEO content, metadata, and contextual modules
 * injected into public storefront routes to maximize search ranking and user engagement.
 */
export interface IPageContent {
  _id?: string;
  /** Exact or normalized URL path (e.g., '/category/power-tools') */
  route: string;
  /** URL slug identifier */
  slug: string;
  /** Content archetype template */
  contentType: TPageContentType;
  /** Current publishing status */
  status: TPageContentStatus;
  /** Primary H1 page heading (overrides default brand/category title if provided) */
  h1?: string;
  /** Custom HTML title tag for SERP display */
  metaTitle?: string;
  /** Custom meta description tag summarizing page contents for search snippets */
  metaDescription?: string;
  /** Meta keywords string */
  metaKeywords?: string;
  /** Rich promotional or introductory copy placed above product listings */
  topContent?: string;
  /** Secondary informational heading placed at the bottom of the page */
  bottomTitle?: string;
  /** Comprehensive educational or buyer advice copy placed at the bottom of the page */
  bottomContent?: string;
  /** List of structured Q&A items for user clarity and rich snippets */
  faqs?: IPageFaqItem[];
  /** Featured subcategories highlighted to guide buyer navigation (category slugs; shown as related links on /category/[slug]) */
  topCategories?: string[];
  /** Heading for the related categories block on a category page */
  relatedTitle?: string;
  /** Featured manufacturer brands highlighted on this category/page */
  topBrands?: string[];
  /** Curated showcase products dynamically displayed */
  popularProducts?: unknown[];
  /** Flag to instruct search engines whether to index the page (true = noindex,follow) */
  noindex?: boolean;
  /** Explicit meta robots directive (e.g. 'noindex, follow') */
  metaRobots?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

