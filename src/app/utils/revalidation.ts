import axios from 'axios';

const REVALIDATION_SECRET =
  process.env.REVALIDATION_SECRET || 'optima-connect-revalidate-secret-2026';
const DOMAIN_URL = (process.env.DOMAIN_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const LIVE_SITE_URL = 'https://www.optimaconnect.in';

interface RevalidateOptions {
  paths?: string[];
  tags?: string[];
  source?: string;
  purgeEverything?: boolean;
}

/**
 * Triggers on-demand ISR revalidation and Cloudflare URL purges via the frontend Next.js revalidation endpoint.
 * Logs every purge with exact timestamp and URLs for auditability and compliance.
 */
export async function triggerOnDemandRevalidation({
  paths = [],
  tags = [],
  source = 'backend-mutation',
  purgeEverything = false,
}: RevalidateOptions): Promise<void> {
  const uniquePaths = Array.from(new Set(paths.filter(Boolean)));
  const uniqueTags = Array.from(new Set(tags.filter(Boolean)));

  if (!purgeEverything && uniquePaths.length === 0 && uniqueTags.length === 0) return;

  const timestamp = new Date().toISOString();
  console.log(`[On-Demand Purge Trigger] [${timestamp}] [Source: ${source}] Starting purge:`, {
    purgeEverything,
    paths: uniquePaths,
    tags: uniqueTags,
  });

  // 1. Trigger via Frontend Next.js API route
  try {
    const revalidateUrl = `${DOMAIN_URL}/api/revalidate`;
    const res = await axios.post(
      revalidateUrl,
      {
        secret: REVALIDATION_SECRET,
        paths: uniquePaths,
        tags: uniqueTags,
        purgeEverything,
      },
      { timeout: 8000 }
    );

    console.log(`[On-Demand Purge Trigger OK] [${timestamp}] Frontend responded:`, res.data);
  } catch (err: any) {
    console.warn(`[On-Demand Purge Trigger Warn] Could not reach frontend at ${DOMAIN_URL}:`, err?.message);
    // If localhost failed, try public domain if distinct
    if (DOMAIN_URL !== LIVE_SITE_URL) {
      try {
        await axios.post(
          `${LIVE_SITE_URL}/api/revalidate`,
          {
            secret: REVALIDATION_SECRET,
            paths: uniquePaths,
            tags: uniqueTags,
            purgeEverything,
          },
          { timeout: 8000 }
        );
        console.log(`[On-Demand Purge Trigger OK] [${timestamp}] Live site revalidated successfully.`);
      } catch (liveErr: any) {
        console.error(`[On-Demand Purge Error] Failed to reach live site for revalidation:`, liveErr?.message);
      }
    }
  }

  // 2. Direct Cloudflare Purge fallback from backend if credentials are configured in backend env
  const cfZoneId = process.env.CF_ZONE_ID;
  const cfToken = process.env.CF_API_TOKEN;

  if (cfZoneId && cfToken && (purgeEverything || uniquePaths.length > 0)) {
    try {
      const purgeUrls = uniquePaths.map((p) => {
        const clean = p.startsWith('/') ? p : `/${p}`;
        return `${LIVE_SITE_URL}${clean}`;
      });

      const body = purgeEverything
        ? { purge_everything: true }
        : { files: purgeUrls.slice(0, 30) };

      const cfRes = await axios.post(
        `https://api.cloudflare.com/client/v4/zones/${cfZoneId}/purge_cache`,
        body,
        {
          headers: {
            Authorization: `Bearer ${cfToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );

      if (cfRes.data?.success) {
        console.log(`[Direct Cloudflare Purge OK] [${timestamp}] Purged from CF:`, purgeEverything ? 'EVERYTHING' : purgeUrls);
      } else {
        console.error(`[Direct Cloudflare Purge FAIL] [${timestamp}]`, cfRes.data);
      }
    } catch (cfErr: any) {
      console.error(`[Direct Cloudflare Purge Error] [${timestamp}]`, cfErr?.message);
    }
  }
}
