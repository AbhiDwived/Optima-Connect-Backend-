/**
 * Standardized search result format rendered by the marketing omnibox/command palette.
 */
export interface ISearchResult {
  /** Target marketing subsystem (e.g., "SEO Task", "Keyword", "Lead") */
  module: string;
  /** Primary display text (e.g. task title, search keyword, lead name) */
  label: string;
  /** Secondary contextual tag (e.g. status, rank, domain rating) */
  sublabel?: string;
  /** Direct frontend dashboard route for instant navigation */
  href: string;
}
