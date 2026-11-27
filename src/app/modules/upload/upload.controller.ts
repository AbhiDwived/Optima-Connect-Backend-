import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { uploadSingleImageToS3, uploadMultipleImagesToS3 } from '../../utils/s3Upload';
import { sanitizeImageBuffer } from '../../utils/imageOptimizer';

/**
 * Helper function: sanitizeUpload
 * 
 * Purpose:
 * Sanitizes, re-encodes, and optimizes an uploaded image buffer before persisting to AWS S3.
 * 
 * Why this is done:
 * 1. Security: Strips dangerous EXIF metadata, embedded scripts, and polyglot exploits using Sharp.
 * 2. Compression & Web Performance: Transcodes diverse raster image formats (JPEG, PNG, GIF)
 *    into high-efficiency WebP, significantly reducing network payload sizes and improving
 *    storefront Core Web Vitals (LCP).
 * 3. Standardization: Guarantees the MIME type is 'image/webp' and updates the original filename
 *    extension to '.webp'.
 */
const sanitizeUpload = async (file: Express.Multer.File): Promise<Express.Multer.File> => ({
  ...file,
  buffer: await sanitizeImageBuffer(file.buffer),
  mimetype: 'image/webp',
  originalname: file.originalname.replace(/\.[^.]+$/, '') + '.webp',
});

/**
 * Helper function: getUploadFolder
 * 
 * Purpose:
 * Validates and sanitizes the target S3 subfolder provided by the client in `req.body.folder`.
 * 
 * Security Controls:
 * - Allows only alphanumeric characters, forward slashes, hyphens, and underscores (max 80 chars).
 * - Explicitly rejects directory traversal sequences ('..') to prevent S3 bucket key poisoning
 *   or writing to restricted parent directories.
 * - Strips leading and trailing slashes for clean S3 key construction.
 * - Defaults safely to 'images' if the provided folder name is missing or invalid.
 */
const getUploadFolder = (value: unknown): string =>
  typeof value === 'string' && /^[a-z0-9/_-]{1,80}$/i.test(value) && !value.includes('..')
    ? value.replace(/^\/+|\/+$/g, '')
    : 'images';

/**
 * Helper function: sanitizeFilesSequentially
 * 
 * Purpose:
 * Sequentially optimizes and sanitizes an array of uploaded image files.
 * 
 * Why Sequential instead of Promise.all?
 * Image processing (decompression, resizing, WebP re-encoding via Sharp) is CPU- and memory-intensive.
 * Processing multiple high-resolution images in parallel via `Promise.all` can cause sudden memory
 * spikes and trigger Node.js out-of-memory (OOM) crashes in memory-constrained environments.
 * Processing sequentially keeps memory usage flat and predictable.
 */
const sanitizeFilesSequentially = async (
  files: Express.Multer.File[],
): Promise<Express.Multer.File[]> => {
  const sanitized: Express.Multer.File[] = [];

  for (const file of files) {
    sanitized.push(await sanitizeUpload(file));
  }
  return sanitized;
};

/**
 * Controller: uploadSingleImage
 * 
 * Action:
 * Handles single image upload requests (`POST /api/v1/upload/single`).
 * 
 * Request Context:
 * - `req.file`: Multer single file buffer object parsed from field 'image'.
 * - `req.body.folder`: (Optional) Custom destination directory key in the S3 bucket.
 * - `req.user`: Authenticated user session info (verified by `authenticate` middleware).
 * 
 * Workflow:
 * 1. Checks that a file was included in the request payload (returns 400 Bad Request if missing).
 * 2. Resolves and sanitizes the destination S3 subfolder.
 * 3. Sanitizes and re-encodes the image buffer to WebP via `sanitizeUpload`.
 *    Returns 400 Bad Request if the buffer is corrupted or unsupported.
 * 4. Streams the sanitized file buffer to AWS S3 using `uploadSingleImageToS3`.
 * 5. Responds with HTTP 200 OK and the public URL of the uploaded S3 asset.
 */
const uploadSingleImage = catchAsync(async (req: Request, res: Response) => {
  if (!req.file) {
    return res.status(httpStatus.BAD_REQUEST).json({
      success: false,
      message: 'No file uploaded',
    });
  }

  const folder = getUploadFolder(req.body.folder);
  let sanitizedFile: Express.Multer.File;
  try {
    sanitizedFile = await sanitizeUpload(req.file);
  } catch {
    return res.status(httpStatus.BAD_REQUEST).json({
      success: false,
      message: 'Invalid, unsupported, or oversized image',
    });
  }
  const imageUrl = await uploadSingleImageToS3(sanitizedFile, folder);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Image uploaded successfully',
    data: { imageUrl },
  });
});

/**
 * Controller: uploadMultipleImages
 * 
 * Action:
 * Handles batch image upload requests (`POST /api/v1/upload/multiple`).
 * 
 * Request Context:
 * - `req.files`: Multer array of file buffers parsed from field 'images' (up to 10 files).
 * - `req.body.folder`: (Optional) Target subfolder path in AWS S3.
 * - `req.user`: Authenticated user session info (verified by `authenticate` middleware).
 * 
 * Workflow:
 * 1. Validates that at least one file was included in `req.files` (returns 400 if empty).
 * 2. Resolves and sanitizes the destination S3 subfolder.
 * 3. Sequentially converts each image to WebP format to prevent memory spikes.
 *    Returns 400 Bad Request if any file fails validation or decompression.
 * 4. Uploads all sanitized files to AWS S3 concurrently via `uploadMultipleImagesToS3`.
 * 5. Returns HTTP 200 OK with an array of public S3 URLs (`imageUrls`).
 */
const uploadMultipleImages = catchAsync(async (req: Request, res: Response) => {
  if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
    return res.status(httpStatus.BAD_REQUEST).json({
      success: false,
      message: 'No files uploaded',
    });
  }

  const folder = getUploadFolder(req.body.folder);
  let sanitizedFiles: Express.Multer.File[];
  try {
    sanitizedFiles = await sanitizeFilesSequentially(req.files);
  } catch {
    return res.status(httpStatus.BAD_REQUEST).json({
      success: false,
      message: 'One or more images are invalid, unsupported, or oversized',
    });
  }
  const imageUrls = await uploadMultipleImagesToS3(sanitizedFiles, folder);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Images uploaded successfully',
    data: { imageUrls },
  });
});

export const UploadController = {
  uploadSingleImage,
  uploadMultipleImages,
};
