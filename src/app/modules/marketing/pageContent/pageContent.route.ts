import express from 'express';
import { auth } from '../../../middlewares/auth';
import { PageContentController } from './pageContent.controller';

const router = express.Router();

/**
 * @route   GET /api/v1/page-content/by-route
 * @desc    Retrieve dynamic SEO content, FAQs, and layout modules for a specific storefront route or slug
 * @access  Public (consumed by frontend SSR / Next.js app)
 */
router.get('/by-route', PageContentController.getPageContentByRoute);

/**
 * @route   GET /api/v1/page-content
 * @desc    Retrieve all page content records with optional filters (contentType, status, searchTerm)
 * @access  Public / Admin
 */
router.get('/', PageContentController.getAllPageContents);

/**
 * @route   POST /api/v1/page-content
 * @desc    Create or update (upsert) SEO metadata and body content for a page route
 * @access  Private / Marketing Admin
 */
router.post('/', auth('admin', 'marketing'), PageContentController.upsertPageContent);

/**
 * @route   PUT /api/v1/page-content
 * @desc    Update or upsert SEO metadata and body content for a page route
 * @access  Private / Marketing Admin
 */
router.put('/', auth('admin', 'marketing'), PageContentController.upsertPageContent);

/**
 * @route   DELETE /api/v1/page-content/:id
 * @desc    Delete page content by document ID
 * @access  Private / Marketing Admin
 */
router.delete('/:id', auth('admin', 'marketing'), PageContentController.deletePageContent);

/**
 * @route   DELETE /api/v1/page-content
 * @desc    Delete page content by route path provided in query or request body
 * @access  Private / Marketing Admin
 */
router.delete('/', auth('admin', 'marketing'), PageContentController.deletePageContent);

export const PageContentRoutes = router;

