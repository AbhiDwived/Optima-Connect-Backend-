import { Request, Response } from 'express';
import Slug from './slug.model';
import slugify from 'slugify';

/**
 * Retrieve all taxonomy slugs from the database.
 * Public endpoint used by storefront client applications to construct
 * dynamic header navigation menus, footer category links, and SEO breadcrumbs.
 *
 * @param req Express Request
 * @param res Express Response returning array of slug objects
 */
const getAllSlugs = async (req: Request, res: Response) => {
  try {
    const slugs = await Slug.find();
    return res.json({ result: "Done", data: slugs });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

/**
 * Create a new taxonomy slug node.
 * Restricts creation to authenticated 'seller' and 'admin' accounts.
 * Automatically generates a lowercase, URL-safe slug string from the provided name
 * and records the author's user ID via `req.user._id`.
 *
 * @param req Express Request with body containing name, description, innerSlugs, and status
 * @param res Express Response returning HTTP 201 with newly created slug document
 */
const createSlug = async (req: Request, res: Response) => {
  try {
    const { name, description, innerSlugs, status } = req.body;

    if (!name || typeof name !== 'string') {
      return res.status(400).json({ result: "Fail", message: 'Name is required' });
    }

    const slug = slugify(name, { lower: true });

    const newSlug = new Slug({
      name,
      slug,
      description: description || '',
      innerSlugs: innerSlugs || [],
      status: status !== undefined ? status : true,
      createdBy: req.user?._id,
    });
    await newSlug.save();

    return res.status(201).json({ result: "Done", data: newSlug });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

/**
 * Authorization guard enforcing ownership and administrative privileges.
 * - 'admin' role has global authority to modify or delete any slug.
 * - 'seller' role is restricted to modifying only slugs they personally authored.
 *
 * @param existing The existing slug document retrieved from database
 * @param req Express Request containing authenticated caller in `req.user`
 * @returns Error message string if unauthorized, or null if access is granted
 */
const getSlugAuthError = (existing: { createdBy?: { toString(): string } | null }, req: Request): string | null => {
  const callerRole = req.user?.role;
  if (callerRole === 'admin') {
    return null;
  }

  const callerId = req.user?._id?.toString();
  const isOwner = !!callerId && !!existing.createdBy && existing.createdBy.toString() === callerId;
  if (!isOwner) {
    return 'You can only modify your own slugs';
  }
  return null;
};

/**
 * Append a nested child slug name to an existing slug's `innerSlugs` array.
 * Validates slug existence and verifies caller authorization via `getSlugAuthError`.
 *
 * @param req Express Request with URL param `id` and body `innerSlugName`
 * @param res Express Response returning updated slug document
 */
const addInnerSlug = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { innerSlugName } = req.body;

    if (!innerSlugName) {
      return res.status(400).json({ result: "Fail", message: 'Inner Slug name is required' });
    }

    const existing = await Slug.findById(id);
    if (!existing) {
      return res.status(404).json({ result: "Fail", message: 'Slug not found' });
    }

    const authError = getSlugAuthError(existing, req);
    if (authError) {
      return res.status(403).json({ result: "Fail", message: authError });
    }

    const updated = await Slug.findByIdAndUpdate(
      id,
      { $push: { innerSlugs: innerSlugName } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ result: "Fail", message: 'Slug not found' });
    }

    return res.json({ result: "Done", data: updated });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

/**
 * Delete a taxonomy slug by ID.
 * Enforces ownership checks to ensure sellers cannot delete slugs created by others.
 * Admins retain global deletion privileges.
 *
 * @param req Express Request with URL param `id`
 * @param res Express Response confirming deletion
 */
const deleteSlug = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await Slug.findById(id);
    if (!existing) {
      return res.status(404).json({ result: "Fail", message: 'Slug not found' });
    }

    const authError = getSlugAuthError(existing, req);
    if (authError) {
      return res.status(403).json({ result: "Fail", message: authError });
    }

    const deleted = await Slug.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({ result: "Fail", message: 'Slug not found' });
    }

    return res.json({ result: "Done", message: 'Slug deleted successfully' });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

/**
 * Update an existing taxonomy slug node by ID.
 * If the display name is updated, automatically regenerates the URL-safe slug string.
 * Enforces author ownership or admin role.
 *
 * @param req Express Request with URL param `id` and body containing updated attributes
 * @param res Express Response returning the updated slug document
 */
const updateSlug = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, innerSlugs, description, status } = req.body;

    if (!name) {
      return res.status(400).json({ result: "Fail", message: 'Name is required' });
    }

    const existing = await Slug.findById(id);
    if (!existing) {
      return res.status(404).json({ result: "Fail", message: 'Slug not found' });
    }

    const authError = getSlugAuthError(existing, req);
    if (authError) {
      return res.status(403).json({ result: "Fail", message: authError });
    }

    const slug = slugify(name, { lower: true });
    const updateData: Record<string, unknown> = { name, slug };

    if (description !== undefined) updateData.description = description;
    if (innerSlugs !== undefined) updateData.innerSlugs = innerSlugs;
    if (status !== undefined) updateData.status = status;

    const updated = await Slug.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ result: "Fail", message: 'Slug not found' });
    }

    return res.json({ result: "Done", data: updated });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

export const SlugControllers = {
  createSlug,
  getAllSlugs,
  addInnerSlug,
  updateSlug,
  deleteSlug,
};