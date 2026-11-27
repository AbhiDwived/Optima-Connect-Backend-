import httpStatus from 'http-status';
import axios from 'axios';
import dns from 'dns/promises';
import net from 'net';
import AppError from '../../../errors/AppError';
import {
  TechnicalSnapshot,
  OnPageIssue,
  RedirectRule,
  SchemaCoverageItem,
  StructuredDataTest,
} from './technicalSeo.model';
import {
  ITechnicalSnapshot,
  IOnPageIssue,
  IRedirectRule,
  ISchemaCoverageItem,
  IStructuredDataTest,
  IValidatorResult,
  TSchemaType,
} from './technicalSeo.interface';
import { SeoTask } from '../seoTask/seoTask.model';
import { ActivityLogService } from '../activityLog/activityLog.service';

/** Complete taxonomy list of mandatory Schema.org types for eCommerce and local SEO */
const SCHEMA_TYPES: TSchemaType[] = [
  'Product',
  'Organization',
  'Breadcrumb',
  'FAQ',
  'LocalBusiness',
  'Speakable',
  'QAPage',
  'Dataset',
  'Article',
  'Review',
  'Website',
  'ItemList',
  'HowTo',
  'Person',
  'DefinedTerm',
];

/**
 * Creates a new technical SEO snapshot and logs the event to `ActivityLogService`.
 */
const createSnapshot = async (
  payload: Partial<ITechnicalSnapshot>,
  userId?: string,
  userName?: string
): Promise<ITechnicalSnapshot> => {
  const snapshot = await TechnicalSnapshot.create({
    ...payload,
    checkedBy: userId,
    checkedByName: userName,
  });
  await ActivityLogService.logActivity({
    module: 'technical-seo',
    action: 'snapshotLogged',
    entityType: 'technicalSnapshot',
    entityId: snapshot._id?.toString(),
    summary: 'Logged a new Technical SEO health snapshot',
    actorId: userId,
    actorName: userName,
  });
  return snapshot;
};

/**
 * Fetches the most recent snapshot for real-time dashboard health indicators.
 */
const getLatestSnapshot = async (): Promise<ITechnicalSnapshot | null> => {
  return await TechnicalSnapshot.findOne().sort({ checkedAt: -1 });
};

/**
 * Retrieves the 50 most recent snapshots to plot historical trend lines.
 */
const getSnapshotHistory = async (): Promise<ITechnicalSnapshot[]> => {
  return await TechnicalSnapshot.find().sort({ checkedAt: -1 }).limit(50);
};

/**
 * Computes whether Phase 0 emergency blockers remain incomplete.
 * If Phase 0 tasks (such as SSR product catalog hydration) are unfinished,
 * an accuracy warning is shown because crawl audits may evaluate unhydrated DOM.
 */
const getDataAccuracyBanner = async () => {
  const phase0Tasks = await SeoTask.find({ phaseNumber: 0 });
  const doneCount = phase0Tasks.filter((t) => t.status === 'Done').length;
  return {
    total: phase0Tasks.length,
    doneCount,
    allDone: phase0Tasks.length > 0 && doneCount === phase0Tasks.length,
  };
};

/**
 * Logs a new on-page crawl defect into the registry.
 */
const createIssue = async (payload: Partial<IOnPageIssue>): Promise<IOnPageIssue> => {
  return await OnPageIssue.create(payload);
};

/**
 * Queries defects with optional filtering by type and status.
 */
const getIssues = async (filters: { type?: string; status?: string }): Promise<IOnPageIssue[]> => {
  const query: Record<string, unknown> = {};
  if (filters.type) query.type = filters.type;
  if (filters.status) query.status = filters.status;
  return await OnPageIssue.find(query).sort({ detectedAt: -1 });
};

/**
 * Updates an on-page defect (e.g. marking it fixed or attaching detail notes).
 */
const updateIssue = async (id: string, payload: Partial<IOnPageIssue>): Promise<IOnPageIssue> => {
  const issue = await OnPageIssue.findByIdAndUpdate(id, payload, { new: true });
  if (!issue) {
    throw new AppError(httpStatus.NOT_FOUND, 'Issue not found');
  }
  return issue;
};

/**
 * Deletes an on-page defect record.
 */
const deleteIssue = async (id: string): Promise<void> => {
  const issue = await OnPageIssue.findByIdAndDelete(id);
  if (!issue) {
    throw new AppError(httpStatus.NOT_FOUND, 'Issue not found');
  }
};

/**
 * Configures a URL redirect rule with creator attribution.
 */
const createRedirect = async (payload: Partial<IRedirectRule>, userId?: string): Promise<IRedirectRule> => {
  return await RedirectRule.create({ ...payload, createdBy: userId });
};

/**
 * Lists all redirection rules ordered by creation timestamp.
 */
const getRedirects = async (): Promise<IRedirectRule[]> => {
  return await RedirectRule.find().sort({ createdAt: -1 });
};

/**
 * Updates redirection rule target paths or active toggle.
 */
const updateRedirect = async (id: string, payload: Partial<IRedirectRule>): Promise<IRedirectRule> => {
  const rule = await RedirectRule.findByIdAndUpdate(id, payload, { new: true });
  if (!rule) {
    throw new AppError(httpStatus.NOT_FOUND, 'Redirect rule not found');
  }
  return rule;
};

/**
 * Deletes a redirection rule from the routing table.
 */
const deleteRedirect = async (id: string): Promise<void> => {
  const rule = await RedirectRule.findByIdAndDelete(id);
  if (!rule) {
    throw new AppError(httpStatus.NOT_FOUND, 'Redirect rule not found');
  }
};

/**
 * Retrieves Schema.org implementation coverage.
 * Auto-seeds missing standard schema types with status 'missing' if not yet present in DB.
 */
const getSchemaCoverage = async (): Promise<ISchemaCoverageItem[]> => {
  const existing = await SchemaCoverageItem.find();
  const existingTypes = new Set(existing.map((item) => item.schemaType));
  const missingTypes = SCHEMA_TYPES.filter((schemaType) => !existingTypes.has(schemaType));
  if (missingTypes.length > 0) {
    await SchemaCoverageItem.insertMany(missingTypes.map((schemaType) => ({ schemaType, status: 'missing' })));
    return await SchemaCoverageItem.find();
  }
  return existing;
};


/**
 * Upserts implementation status and notes for an individual Schema.org type.
 */
const updateSchemaCoverage = async (
  schemaType: string,
  payload: Partial<ISchemaCoverageItem>
): Promise<ISchemaCoverageItem> => {
  const item = await SchemaCoverageItem.findOneAndUpdate(
    { schemaType },
    { ...payload, lastCheckedAt: new Date() },
    { new: true, upsert: true }
  );
  return item;
};

/**
 * Compiles an executive technical SEO dashboard summary.
 * Concurrently resolves the latest snapshot, open defects count, active redirects,
 * and calculates Schema.org catalog completion percentage.
 */
const getSummary = async () => {
  const [latest, openIssues, activeRedirects, schemaCoverage] = await Promise.all([
    getLatestSnapshot(),
    OnPageIssue.countDocuments({ status: 'open' }),
    RedirectRule.countDocuments({ isActive: true }),
    getSchemaCoverage(),
  ]);
  const implementedCount = schemaCoverage.filter((s) => s.status === 'implemented').length;
  return {
    latest,
    openIssues,
    activeRedirects,
    schemaCoveragePercent: Math.round((implementedCount / SCHEMA_TYPES.length) * 100),
  };
};

/**
 * Appends a JavaScript runtime error to the latest snapshot (or creates a fallback snapshot).
 */
const logJsError = async (message: string, pageUrl?: string): Promise<ITechnicalSnapshot> => {
  let latest = await TechnicalSnapshot.findOne().sort({ checkedAt: -1 });
  if (!latest) {
    latest = await TechnicalSnapshot.create({ cwvMobileStatus: 'unknown', cwvDesktopStatus: 'unknown' });
  }
  latest.jsErrors = [...(latest.jsErrors ?? []), { message, pageUrl, detectedAt: new Date() }];
  await latest.save();
  return latest;
};

/**
 * Persists an individual Schema.org structured data test outcome.
 */
const addStructuredDataTest = async (payload: Partial<IStructuredDataTest>): Promise<IStructuredDataTest> => {
  return await StructuredDataTest.create({ ...payload, testedAt: new Date() });
};

/**
 * Retrieves the 100 most recent structured data test runs.
 */
const getStructuredDataTests = async (): Promise<IStructuredDataTest[]> => {
  return await StructuredDataTest.find().sort({ testedAt: -1 }).limit(100);
};

/**
 * Evaluates whether an IP address belongs to loopback, private, link-local, or special-purpose subnets.
 *
 * Why this check exists (SSRF Defense):
 * Protects backend services against Server-Side Request Forgery (SSRF) when live validating external URLs.
 * Rejects RFC 1918 private subnets (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16), loopback (127.0.0.0/8, ::1),
 * cloud metadata endpoints (169.254.169.254), and IPv6 unique local / mapped addresses.
 */
const isPrivateOrLoopbackIp = (ip: string): boolean => {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 127) return true; // Loopback (127.0.0.0/8)
    if (a === 10) return true; // Private Class A (10.0.0.0/8)
    if (a === 172 && b >= 16 && b <= 31) return true; // Private Class B (172.16.0.0/12)
    if (a === 192 && b === 168) return true; // Private Class C (192.168.0.0/16)
    if (a === 169 && b === 254) return true; // Link-local / AWS/GCP Instance Metadata (169.254.0.0/16)
    if (a === 0) return true; // Current network
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true; // IPv6 loopback / unspecified
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) return isPrivateOrLoopbackIp(mapped);
    }
    if (normalized.startsWith('fe80:')) return true; // Link-local unicast
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // Unique local address (ULA)
    return false;
  }
  return true; // Reject unrecognized IP formats by default
};

/**
 * Validates that an outbound HTTP request targets a safe, publicly resolvable internet host.
 * Resolves the hostname via DNS lookup and verifies the resolved IP is not a private/loopback address.
 */
export const isSafePublicUrl = async (url: string): Promise<boolean> => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const hostname = parsed.hostname;
  if (hostname.toLowerCase() === 'localhost') return false;

  if (net.isIP(hostname)) {
    return !isPrivateOrLoopbackIp(hostname);
  }

  try {
    const { address } = await dns.lookup(hostname);
    return !isPrivateOrLoopbackIp(address);
  } catch {
    // DNS resolution failure
    return false;
  }
};

/**
 * Fetches and audits robots.txt live from the target base URL.
 * Enforces strict SSRF defense, prevents HTTP redirect loops, and verifies user-agent/sitemap directives.
 */
const validateRobotsTxt = async (baseUrl: string): Promise<IValidatorResult> => {
  const url = `${baseUrl.replace(/\/$/, '')}/robots.txt`;
  const issues: string[] = [];
  if (!(await isSafePublicUrl(url))) {
    issues.push('Refused to fetch: target host is not a public, externally-reachable address');
    return { url, passed: false, issues, checkedAt: new Date() };
  }
  try {
    const res = await axios.get(url, { timeout: 8000, validateStatus: () => true, maxRedirects: 0 });
    if (res.status !== 200) {
      issues.push(`robots.txt returned HTTP ${res.status}`);
    } else {
      const text = String(res.data);
      if (!/user-agent\s*:/i.test(text)) issues.push('No "User-agent:" directive found');
      if (!/sitemap\s*:/i.test(text)) issues.push('No "Sitemap:" directive found (recommended)');
      if (/disallow\s*:\s*\/\s*$/im.test(text)) issues.push('"Disallow: /" found — this blocks the entire site');
    }
  } catch (err) {
    issues.push(`Could not fetch robots.txt: ${(err as Error).message}`);
  }
  return { url, passed: issues.length === 0, issues, checkedAt: new Date() };
};

/**
 * Fetches and audits XML sitemap live from the target base URL.
 * Checks for valid XML prologue, urlset root tags, and populated loc nodes.
 */
const validateSitemap = async (baseUrl: string): Promise<IValidatorResult> => {
  const url = `${baseUrl.replace(/\/$/, '')}/sitemap.xml`;
  const issues: string[] = [];
  if (!(await isSafePublicUrl(url))) {
    issues.push('Refused to fetch: target host is not a public, externally-reachable address');
    return { url, passed: false, issues, checkedAt: new Date() };
  }
  try {
    const res = await axios.get(url, { timeout: 8000, validateStatus: () => true, maxRedirects: 0 });
    if (res.status !== 200) {
      issues.push(`sitemap.xml returned HTTP ${res.status}`);
    } else {
      const text = String(res.data);
      if (!text.includes('<?xml')) issues.push('Missing XML declaration');
      if (!/<urlset|<sitemapindex/i.test(text)) issues.push('No <urlset> or <sitemapindex> root element found');
      const urlCount = (text.match(/<loc>/gi) ?? []).length;
      if (urlCount === 0) issues.push('No <loc> entries found');
    }
  } catch (err) {
    issues.push(`Could not fetch sitemap.xml: ${(err as Error).message}`);
  }
  return { url, passed: issues.length === 0, issues, checkedAt: new Date() };
};


export const TechnicalSeoService = {
  createSnapshot,
  getLatestSnapshot,
  getSnapshotHistory,
  getDataAccuracyBanner,
  createIssue,
  getIssues,
  updateIssue,
  deleteIssue,
  createRedirect,
  getRedirects,
  updateRedirect,
  deleteRedirect,
  getSchemaCoverage,
  updateSchemaCoverage,
  getSummary,
  logJsError,
  addStructuredDataTest,
  getStructuredDataTests,
  validateRobotsTxt,
  validateSitemap,
};
