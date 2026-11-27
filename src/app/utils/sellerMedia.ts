
export function isManagedSellerMediaUrl(
  value: unknown,
  bucket: string,
  region: string,
  cdnHost?: string,
): value is string {
  if (typeof value !== 'string' || !value || value.length > 2_048) return false;

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;

    const expectedHost = `${bucket}.s3.${region}.amazonaws.com`.toLowerCase();
    const allowedCdnHost = (cdnHost || 'd1byysqtn3kc9d.cloudfront.net').toLowerCase();
    const hostname = url.hostname.toLowerCase();
    const isAllowedHost =
      hostname === expectedHost ||
      hostname === allowedCdnHost ||
      hostname.endsWith('.cloudfront.net');

    if (!isAllowedHost) return false;

    return /^\/seller-(logos|banners)\/[0-9a-f-]+\.(webp|jpe?g|png|gif)$/i.test(url.pathname);
  } catch {
    return false;
  }
}
