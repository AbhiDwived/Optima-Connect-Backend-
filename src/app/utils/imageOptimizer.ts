import sharp from 'sharp';
import logger from './logger';

const MAX_IMAGE_WIDTH = 10_000;
const MAX_IMAGE_HEIGHT = 10_000;
const MAX_IMAGE_PIXELS = 40_000_000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const MAX_DECOMPRESSION_RATIO = 1_000;

export interface ImageVariantResult {
  size: number;
  buffer: Buffer;
  mimeType: string;
  width: number;
  height: number;
}

export interface OptimizedVariants {
  thumb?: ImageVariantResult;  
  medium?: ImageVariantResult; 
  large?: ImageVariantResult;  
  zoom?: ImageVariantResult;   
}

export async function validateImageBuffer(buffer: Buffer): Promise<{ isValid: boolean; format?: string; width?: number; height?: number }> {
  try {
    if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
      return { isValid: false };
    }
    const metadata = await sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS }).metadata();
    if (!metadata.format || !['jpeg', 'jpg', 'png', 'webp', 'avif', 'tiff', 'gif'].includes(metadata.format)) {
      return { isValid: false };
    }
    if (!metadata.width || !metadata.height ||
        metadata.width > MAX_IMAGE_WIDTH || metadata.height > MAX_IMAGE_HEIGHT ||
        metadata.width * metadata.height > MAX_IMAGE_PIXELS) {
      return { isValid: false };
    }
    const decodedBytes = metadata.width * metadata.height * 4;
    if (decodedBytes / buffer.length > MAX_DECOMPRESSION_RATIO) {
      return { isValid: false };
    }
    return {
      isValid: true,
      format: metadata.format,
      width: metadata.width,
      height: metadata.height,
    };
  } catch (err) {
    logger.warn('Failed image validation check:', err);
    return { isValid: false };
  }
}

export async function sanitizeImageBuffer(buffer: Buffer): Promise<Buffer> {
  const validation = await validateImageBuffer(buffer);
  if (!validation.isValid) {
    throw new Error('Invalid or oversized image');
  }

  return sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS, animated: true })
    .rotate()
    .webp({ quality: 82, effort: 4, alphaQuality: 82 })
    .toBuffer();
}

export async function generateImageVariants(buffer: Buffer): Promise<OptimizedVariants> {
  const metadata = await sharp(buffer).metadata();
  const sourceWidth = metadata.width || 800;

  const basePipeline = sharp(buffer).rotate();

  const variantSizes: Array<{ name: keyof OptimizedVariants; targetWidth: number; minSourceWidth?: number }> = [
    { name: 'thumb', targetWidth: 400 },
    { name: 'medium', targetWidth: 600 },
    { name: 'large', targetWidth: 1000 },
    { name: 'zoom', targetWidth: 1600, minSourceWidth: 1200 },
  ];

  const results: OptimizedVariants = {};

  for (const { name, targetWidth, minSourceWidth } of variantSizes) {

    if (minSourceWidth && sourceWidth < minSourceWidth) {
      continue;
    }

    try {

      const effectiveWidth = Math.min(sourceWidth, targetWidth);

      const resizedBuffer = await basePipeline
        .clone()
        .resize({
          width: effectiveWidth,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({
          quality: 80,
          effort: 4,
          alphaQuality: 80,
        })
        .toBuffer();

      const resizedMeta = await sharp(resizedBuffer).metadata();

      results[name] = {
        size: targetWidth,
        buffer: resizedBuffer,
        mimeType: 'image/webp',
        width: resizedMeta.width || effectiveWidth,
        height: resizedMeta.height || effectiveWidth,
      };
    } catch (error) {
      logger.error(`Error processing variant ${name} (${targetWidth}px):`, error);
    }
  }

  return results;
}

export function getVariantS3Key(originalKey: string, size: number | string): string {

  const cleanKey = originalKey.replace(/^\/+/, '');
  const lastSlashIdx = cleanKey.lastIndexOf('/');
  const filename = lastSlashIdx >= 0 ? cleanKey.substring(lastSlashIdx + 1) : cleanKey;
  const nameWithoutExt = filename.replace(/\.[^/.]+$/, '');

  if (cleanKey.startsWith('products/')) {

    const parts = cleanKey.split('/');
    if (parts.length >= 3 && parts[2] === 'original') {
      return `${parts[0]}/${parts[1]}/optimized/${size}/${nameWithoutExt}.webp`;
    }
    return `products/optimized/${size}/${nameWithoutExt}.webp`;
  }

  return `images/variants/${size}/${nameWithoutExt}.webp`;
}
