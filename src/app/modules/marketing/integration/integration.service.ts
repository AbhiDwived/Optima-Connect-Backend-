import { IntegrationConnection } from './integration.model';
import { IIntegrationConnection } from './integration.interface';

/**
 * Default catalog of external marketing and advertising data sources.
 * Configured with authentication requirements (OAuth2 vs API Key), sync cadences,
 * and prerequisite setup notes.
 */
const SEED_PROVIDERS: Array<Pick<IIntegrationConnection, 'provider' | 'label' | 'authType' | 'cadence' | 'notes'>> = [
  {
    provider: 'ga4',
    label: 'Google Analytics 4',
    authType: 'OAuth2',
    cadence: 'Daily',
    notes: 'No OAuth app credentials configured yet — requires a Google Cloud project + verified GA4 property before this can connect.',
  },
  {
    provider: 'gsc',
    label: 'Google Search Console',
    authType: 'OAuth2',
    cadence: 'Daily',
    notes: 'No OAuth app credentials configured yet — requires a verified Search Console property.',
  },
  {
    provider: 'bingWebmaster',
    label: 'Bing Webmaster Tools',
    authType: 'API key',
    cadence: 'Weekly',
    notes: 'No API key configured yet.',
  },
  {
    provider: 'gbp',
    label: 'Google Business Profile',
    authType: 'OAuth2',
    cadence: 'Weekly',
    notes: 'No OAuth app credentials configured yet — requires a verified GBP listing.',
  },
  {
    provider: 'merchantCenter',
    label: 'Google Merchant Center',
    authType: 'OAuth2',
    cadence: 'Daily',
    notes: 'Future/Phase D item per the requirements doc — no Merchant Center account linked yet.',
  },
  {
    provider: 'googleAds',
    label: 'Google Ads',
    authType: 'OAuth2',
    cadence: 'Daily',
    notes: 'Free to call once connected, but requires an active Ads account with real campaigns. Campaign Manager (M16) runs manual-entry only until this is connected.',
  },
  {
    provider: 'metaMarketing',
    label: 'Meta Marketing API',
    authType: 'OAuth2',
    cadence: 'Daily',
    notes: 'Requires an active Meta Ads account. Campaign Manager (M16) runs manual-entry only until this is connected.',
  },
  {
    provider: 'linkedinMarketing',
    label: 'LinkedIn Marketing API',
    authType: 'OAuth2',
    cadence: 'Daily',
    notes: 'Requires an active LinkedIn Ads account. Campaign Manager (M16) runs manual-entry only until this is connected.',
  },
  {
    provider: 'gtm',
    label: 'Google Tag Manager',
    authType: 'OAuth2',
    cadence: 'On-demand',
    notes: 'No GTM container linked yet.',
  },
];

/**
 * Retrieves all integration connections from the database.
 * If no connections exist yet (first-time boot), automatically seeds the
 * default provider catalog in `notConnected` state.
 */
const getConnections = async (): Promise<IIntegrationConnection[]> => {
  const existing = await IntegrationConnection.find();
  if (existing.length === 0) {
    await IntegrationConnection.insertMany(
      SEED_PROVIDERS.map((p) => ({ ...p, status: 'notConnected' as const }))
    );
    return await IntegrationConnection.find();
  }
  return existing;
};

/**
 * Curated list of high-utility, zero-cost third-party tools for backlink audits,
 * keyword research, competitor intelligence, and schema validation.
 */
const FREE_TOOLS_REFERENCE = [
  { category: 'Backlinks / DR', name: 'Ahrefs Free Backlink Checker', url: 'https://ahrefs.com/backlink-checker', note: 'Top 100 links + DR, no login' },
  { category: 'Backlinks / DR', name: 'Moz Free Link Explorer', url: 'https://moz.com/link-explorer', note: 'Free account, 10 lookups/month' },
  { category: 'Backlinks / DR', name: 'OpenLinkProfiler', url: 'https://openlinkprofiler.org', note: 'Unlimited, free, no login' },
  { category: 'Keywords', name: 'Google Keyword Planner', url: 'https://ads.google.com/home/tools/keyword-planner', note: 'Free with a Google Ads account, zero ad spend required' },
  { category: 'Keywords', name: 'Google Trends', url: 'https://trends.google.com', note: 'Free, unlimited' },
  { category: 'Competitor Traffic', name: 'SimilarWeb', url: 'https://www.similarweb.com', note: 'Free tier, limited lookups/month' },
  { category: 'Competitor Tech Stack', name: 'Wappalyzer', url: 'https://www.wappalyzer.com', note: 'Free browser extension' },
  { category: 'Page Speed', name: 'PageSpeed Insights', url: 'https://pagespeed.web.dev', note: 'Free, also has an API (Section 11)' },
  { category: 'Structured Data', name: 'Rich Results Test', url: 'https://search.google.com/test/rich-results', note: 'Free, validates schema markup' },
];

export const IntegrationService = {
  getConnections,
  getFreeToolsReference: () => FREE_TOOLS_REFERENCE,
};
