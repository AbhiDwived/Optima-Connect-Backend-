import express from 'express';
import { UploadController } from './upload.controller';
import multer from 'multer';
import authenticate from '../../middlewares/authenticate';

const router = express.Router();

/**
 * Configure Multer middleware for memory-based image file uploads.
 * 
 * Why Memory Storage?
 * We store uploaded files in RAM as raw Buffers rather than writing temporary files to disk.
 * This allows our image processing pipeline (Sharp via `sanitizeImageBuffer`) to inspect,
 * optimize, and convert the images directly to WebP format before streaming to AWS S3.
 * It also prevents leftover temporary files on containerized / serverless deployments.
 * 
 * Security & Limits:
 * - 5MB per file maximum size to prevent memory exhaustion and DoS attacks.
 * - Strict regex inspection on both file extension and MIME type to ensure only legitimate
 *   raster web images (JPEG, PNG, GIF, WebP) are accepted for processing.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(file.originalname.toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'));
    }
  },
});

/**
 * Route: POST /single
 * Description: Upload a single image file, optimize/convert it to WebP, and store it on AWS S3.
 * Security & Permissions:
 * - Requires authentication (`authenticate` middleware) to ensure only registered users,
 *   sellers, or administrators can consume S3 storage and processing resources.
 * - Parses a single multipart file under form field 'image'.
 */
router.post('/single', authenticate, upload.single('image'), UploadController.uploadSingleImage);

/**
 * Route: POST /multiple
 * Description: Batch upload up to 10 image files, sequentially optimize/convert them to WebP,
 *              and store them in AWS S3.
 * Security & Permissions:
 * - Requires authentication (`authenticate` middleware).
 * - Caps batch size to a maximum of 10 files per request under form field 'images' to prevent
 *   server CPU and memory spikes during image transcoding.
 */
router.post('/multiple', authenticate, upload.array('images', 10), UploadController.uploadMultipleImages);

export const UploadRoutes = router;