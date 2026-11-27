import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import path from 'path';
import config from '../config';
import logger from './logger';
import crypto from 'crypto';
import type { Response } from 'express';
import { encryptPrivateBuffer, decryptPrivateBuffer } from './privateCrypto';

const s3 = new S3Client({
  region: config.aws.region,
  credentials: {
    accessKeyId: config.aws.access_key_id,
    secretAccessKey: config.aws.secret_access_key,
  },
});

const buildS3Url = (key: string): string => {
  const cleanKey = key.replace(/^\/+/, '');
  if (config.aws.cloudfront_url) {
    const cdnBase = config.aws.cloudfront_url.replace(/\/+$/, '');
    return `${cdnBase}/${cleanKey}`;
  }
  return `https://${config.aws.s3_bucket}.s3.${config.aws.region}.amazonaws.com/${cleanKey}`;
};

const generateFileName = (originalName: string): string => {
  const extension = path.extname(originalName).toLowerCase();
  return `${crypto.randomUUID()}${extension}`;
};

export const uploadSingleImageToS3 = async (
  file: Express.Multer.File,
  folder: string = 'images'
): Promise<string> => {
  const fileName = generateFileName(file.originalname);
  const key = `${folder}/${fileName}`;

  try {

    await s3.send(new PutObjectCommand({
      Bucket: config.aws.s3_bucket,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
      CacheControl: 'public, max-age=31536000, immutable',
    }));

    const originalUrl = buildS3Url(key);

    if (file.mimetype && file.mimetype.startsWith('image/')) {
      try {
        const { validateImageBuffer, generateImageVariants, getVariantS3Key } = await import('./imageOptimizer');
        const validation = await validateImageBuffer(file.buffer);

        if (validation.isValid) {
          const variants = await generateImageVariants(file.buffer);

          const variantUploads = Object.values(variants).map(async (variant) => {
            if (!variant) return;
            const variantKey = getVariantS3Key(key, variant.size);
            await s3.send(new PutObjectCommand({
              Bucket: config.aws.s3_bucket,
              Key: variantKey,
              Body: variant.buffer,
              ContentType: 'image/webp',
              CacheControl: 'public, max-age=31536000, immutable',
            }));
          });

          await Promise.all(variantUploads);
        }
      } catch (optError) {

        logger.warn(`[ImageOptimizer] Failed to generate variants for ${key}:`, optError);
      }
    }

    return originalUrl;
  } catch (error) {
    throw new Error(`Failed to upload image to S3: ${error}`);
  }
};

export const uploadBufferToS3 = async (
  buffer: Buffer,
  fileName: string,
  contentType: string,
  folder: string = 'files'
): Promise<string> => {
  const key = `${folder}/${Date.now()}-${fileName}`;

  try {
    await s3.send(new PutObjectCommand({
      Bucket: config.aws.s3_bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    }));
    return buildS3Url(key);
  } catch (error) {
    throw new Error(`Failed to upload file to S3: ${error}`);
  }
};

export const uploadMultipleImagesToS3 = async (
  files: Express.Multer.File[],
  folder: string = 'images'
): Promise<string[]> => {
  const uploadPromises = files.map(file => uploadSingleImageToS3(file, folder));
  return Promise.all(uploadPromises);
};

export const deleteImageFromS3 = async (imageUrl: string): Promise<void> => {
  try {

    const url = new URL(imageUrl);
    let key = url.pathname.replace(/^\/+/, '');
    if (key.startsWith('optimaconnect/')) {
      key = key.replace(/^optimaconnect\//, '');
    }

    await s3.send(new DeleteObjectCommand({
      Bucket: config.aws.s3_bucket,
      Key: key,
    }));
  } catch (error) {
    throw new Error(`Failed to delete image from S3: ${error}`);
  }
};

/**
 * Uploads a buffer to a caller-chosen, exact S3 key (no random/timestamp prefix).
 * Used for private documents (invoices, shipping labels, DB backups) that must be
 * re-fetchable by a stable, predictable key rather than a one-off generated name.
 * The body is AES-256-GCM encrypted (see privateCrypto) so a misconfigured public bucket
 * still exposes only ciphertext. No CacheControl is set and no public URL is returned — access must go through
 * `streamS3ObjectToResponse` behind an authenticated route, never a direct link.
 */
export const uploadPrivateObjectToS3 = async (
  buffer: Buffer,
  key: string,
  contentType: string
): Promise<string> => {
  try {
    await s3.send(new PutObjectCommand({
      Bucket: config.aws.private_bucket,
      Key: key,
      Body: encryptPrivateBuffer(buffer),
      // Stored as opaque bytes; the real type is kept in metadata and restored on download.
      ContentType: 'application/octet-stream',
      Metadata: { 'doc-content-type': contentType },
    }));
    return key;
  } catch (error) {
    throw new Error(`Failed to upload private object to S3 (key: ${key}): ${error}`);
  }
};

export const s3ObjectExists = async (key: string): Promise<boolean> => {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: config.aws.private_bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
};

/** S3 delete is idempotent (no error on a missing key), matching the previous fs.unlinkSync-if-exists cleanup semantics. */
export const deleteS3ObjectByKey = async (key: string): Promise<void> => {
  await s3.send(new DeleteObjectCommand({ Bucket: config.aws.private_bucket, Key: key }));
};

/**
 * Streams a private S3 object straight through to an Express response (no public URL
 * is ever generated). Returns false if the key doesn't exist so the caller can respond
 * 404 the same way it did when checking `fs.existsSync` against a local file.
 */
export const streamS3ObjectToResponse = async (
  key: string,
  res: Response,
  downloadFilename?: string
): Promise<boolean> => {
  try {
    const result = await s3.send(new GetObjectCommand({ Bucket: config.aws.private_bucket, Key: key }));
    if (!result.Body) return false;

    const plain = decryptPrivateBuffer(Buffer.from(await result.Body.transformToByteArray()));

    const storedType = result.Metadata?.['doc-content-type'];
    res.setHeader('Content-Type', storedType || result.ContentType || 'application/octet-stream');
    if (downloadFilename) {
      res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
    }
    res.setHeader('Content-Length', String(plain.length));

    res.end(plain);
    return true;
  } catch (error) {
    const err = error as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
      return false;
    }
    throw error;
  }
};

export default s3;
