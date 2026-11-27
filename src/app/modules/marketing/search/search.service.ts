import { SeoTask } from '../seoTask/seoTask.model';
import { Keyword } from '../keyword/keyword.model';
import { Backlink } from '../backlink/backlink.model';
import { Campaign } from '../campaign/campaign.model';
import { Lead } from '../lead/lead.model';
import { Competitor } from '../competitor/competitor.model';
import { ContentItem } from '../contentItem/contentItem.model';
import { ISearchResult } from './search.interface';

/** Maximum results to return per marketing sub-module to keep search responses sub-50ms */
const RESULT_LIMIT_PER_MODULE = 5;

/**
 * Escapes characters with special meaning in RegExp to prevent ReDoS
 * (Regular Expression Denial of Service) and syntax errors from raw user input.
 */
const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Performs a fast, unified search across 7 distinct marketing domain collections:
 * 1. Checks minimum length (>= 2 characters) to avoid overly broad, slow full-collection scans.
 * 2. Compiles case-insensitive regex safely using `escapeRegex`.
 * 3. Dispatches queries to SeoTask, Keyword, Backlink, Campaign, Lead, Competitor, and ContentItem
 *    simultaneously via `Promise.all` using `.lean()` for optimal throughput.
 * 4. Normalizes matching records into standard `ISearchResult` items with direct frontend navigation URLs.
 */
const globalSearch = async (q: string): Promise<ISearchResult[]> => {
  const query = q.trim();
  if (query.length < 2) return [];

  const regex = new RegExp(escapeRegex(query), 'i');
  const limit = RESULT_LIMIT_PER_MODULE;

  const [tasks, keywords, backlinks, campaigns, leads, competitors, contentItems] = await Promise.all([
    SeoTask.find({ title: regex }).limit(limit).select('title status').lean(),
    Keyword.find({ term: regex }).limit(limit).select('term currentRank').lean(),
    Backlink.find({ referringDomain: regex }).limit(limit).select('referringDomain status').lean(),
    Campaign.find({ name: regex }).limit(limit).select('name channel').lean(),
    Lead.find({ $or: [{ name: regex }, { email: regex }, { companyName: regex }] })
      .limit(limit)
      .select('name email pipelineStage')
      .lean(),
    Competitor.find({ domain: regex }).limit(limit).select('domain domainRating').lean(),
    ContentItem.find({ title: regex }).limit(limit).select('title editorialStatus').lean(),
  ]);

  const results: ISearchResult[] = [];

  tasks.forEach((t) =>
    results.push({
      module: 'SEO Task',
      label: t.title,
      sublabel: t.status,
      href: '/dashboard/marketing/seo-tasks',
    })
  );
  keywords.forEach((k) =>
    results.push({
      module: 'Keyword',
      label: k.term,
      sublabel: k.currentRank ? `Rank #${k.currentRank}` : 'Not ranking',
      href: '/dashboard/marketing/keywords',
    })
  );
  backlinks.forEach((b) =>
    results.push({
      module: 'Backlink',
      label: b.referringDomain,
      sublabel: b.status,
      href: '/dashboard/marketing/backlinks',
    })
  );
  campaigns.forEach((c) =>
    results.push({
      module: 'Campaign',
      label: c.name,
      sublabel: c.channel,
      href: '/dashboard/marketing/campaigns',
    })
  );
  leads.forEach((l) =>
    results.push({
      module: 'Lead',
      label: l.name,
      sublabel: l.pipelineStage,
      href: '/dashboard/marketing/leads',
    })
  );
  competitors.forEach((c) =>
    results.push({
      module: 'Competitor',
      label: c.domain,
      sublabel: c.domainRating ? `DR ${c.domainRating}` : undefined,
      href: '/dashboard/marketing/competitors',
    })
  );
  contentItems.forEach((c) =>
    results.push({
      module: 'Content',
      label: c.title,
      sublabel: c.editorialStatus,
      href: '/dashboard/marketing/content',
    })
  );

  return results;
};

export const SearchService = {
  globalSearch,
};
