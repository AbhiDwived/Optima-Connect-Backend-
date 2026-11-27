import { Request, Response } from 'express';
import SubSlug from './subslug.model';
import Slug from '../slug/slug.model';
import slugify from 'slugify';

/**
 * Retrieve all second-tier SubSlugs across the catalog.
 * Populates parentSlug display name and slug string for breadcrumbs and navigation.
 *
 * @param req Express Request
 * @param res Express Response returning array of SubSlug objects
 */
const getAllSubSlugs = async (req: Request, res: Response) => {
  try {
    const subSlugs = await SubSlug.find().populate('parentSlug', 'name slug');
    return res.json({ result: "Done", data: subSlugs });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

/**
 * Retrieve all SubSlugs nested under a specific parent Slug ID.
 * Used when a shopper selects a top-level category to display child sub-categories.
 *
 * @param req Express Request with URL param `slugId`
 * @param res Express Response returning filtered array of SubSlug objects
 */
const getSubSlugsByParent = async (req: Request, res: Response) => {
  try {
    const { slugId } = req.params;
    const subSlugs = await SubSlug.find({ parentSlug: slugId }).populate('parentSlug', 'name slug');
    return res.json({ result: "Done", data: subSlugs });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

/**
 * Create a new SubSlug nested under a specified parent Slug.
 * Restricted to authenticated 'seller' and 'admin' roles.
 *
 * 1. Validates presence and existence of parent Slug in the database.
 * 2. Generates initial lowercase slug using `slugify`.
 * 3. Resolves potential naming collisions under the same parent by automatically appending
 *    incremental numerical suffixes (`-1`, `-2`, etc.) until a unique slug is achieved.
 * 4. Records author identity via `req.user?._id`.
 *
 * @param req Express Request with body containing parentSlug, name, description, innerSubSlugs, status
 * @param res Express Response returning HTTP 201 with created SubSlug document
 */
const createSubSlug = async (req: Request, res: Response) => {
  try {
    const { parentSlug, name, description, innerSubSlugs, status } = req.body;

    if (!parentSlug || !name) {
      return res.status(400).json({ result: "Fail", message: 'Parent Slug and Name are required' });
    }

    const parentExists = await Slug.findById(parentSlug);
    if (!parentExists) {
      return res.status(404).json({ result: "Fail", message: 'Parent Slug not found' });
    }

    let slug = slugify(name, { lower: true });
    let counter = 1;

    // Resolve naming collisions within the same parent category
    while (await SubSlug.findOne({ slug, parentSlug })) {
      slug = slugify(name, { lower: true }) + '-' + counter;
      counter++;
    }

    const newSubSlug = new SubSlug({
      parentSlug,
      name,
      slug,
      description: description || '',
      innerSubSlugs: innerSubSlugs || [],
      status: status !== undefined ? status : true,
      createdBy: req.user?._id,
    });

    await newSubSlug.save();
    return res.status(201).json({ result: "Done", data: newSubSlug });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

/**
 * Authorization guard enforcing administrative privileges and seller tenant ownership.
 * - 'admin' role has global authority to modify or delete any SubSlug.
 * - 'seller' role is restricted to modifying only SubSlugs they personally authored.
 *
 * @param existing SubSlug document retrieved from database
 * @param req Express Request containing authenticated caller in `req.user`
 * @returns Error string if unauthorized, or null if permitted
 */
const getSubSlugAuthError = (existing: { createdBy?: { toString(): string } | null }, req: Request): string | null => {
  const callerRole = req.user?.role;
  if (callerRole === 'admin') {
    return null;
  }

  const callerId = req.user?._id?.toString();
  const isOwner = !!callerId && !!existing.createdBy && existing.createdBy.toString() === callerId;
  if (!isOwner) {
    return 'You can only modify your own subslugs';
  }
  return null;
};

/**
 * Append an inner sub-slug label to an existing SubSlug document.
 * Validates document existence and author ownership via `getSubSlugAuthError`.
 *
 * @param req Express Request with param `id` and body `innerSubSlugName`
 * @param res Express Response returning updated SubSlug document
 */
const addInnerSubSlug = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { innerSubSlugName } = req.body;

    if (!innerSubSlugName) {
      return res.status(400).json({ result: "Fail", message: 'Inner SubSlug name is required' });
    }

    const existing = await SubSlug.findById(id);
    if (!existing) {
      return res.status(404).json({ result: "Fail", message: 'SubSlug not found' });
    }

    const authError = getSubSlugAuthError(existing, req);
    if (authError) {
      return res.status(403).json({ result: "Fail", message: authError });
    }

    const updated = await SubSlug.findByIdAndUpdate(
      id,
      { $push: { innerSubSlugs: innerSubSlugName } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ result: "Fail", message: 'SubSlug not found' });
    }

    return res.json({ result: "Done", data: updated });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

/**
 * Delete a SubSlug by document ID.
 * Enforces author ownership or admin role.
 *
 * @param req Express Request with param `id`
 * @param res Express Response confirming deletion
 */
const deleteSubSlug = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await SubSlug.findById(id);
    if (!existing) {
      return res.status(404).json({ result: "Fail", message: 'SubSlug not found' });
    }

    const authError = getSubSlugAuthError(existing, req);
    if (authError) {
      return res.status(403).json({ result: "Fail", message: authError });
    }

    const deleted = await SubSlug.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({ result: "Fail", message: 'SubSlug not found' });
    }

    return res.json({ result: "Done", message: 'SubSlug deleted successfully' });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

/**
 * Update an existing SubSlug node by ID.
 * If display name is updated, regenerates the URL slug.
 * If parentSlug is updated, verifies that the new parent exists.
 * Enforces author ownership or admin role.
 *
 * @param req Express Request with param `id` and body containing updated fields
 * @param res Express Response returning updated SubSlug document
 */
const updateSubSlug = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, parentSlug, innerSubSlugs, description, status } = req.body;

    if (!name) {
      return res.status(400).json({ result: "Fail", message: 'Name is required' });
    }

    const existing = await SubSlug.findById(id);
    if (!existing) {
      return res.status(404).json({ result: "Fail", message: 'SubSlug not found' });
    }

    const authError = getSubSlugAuthError(existing, req);
    if (authError) {
      return res.status(403).json({ result: "Fail", message: authError });
    }

    const slug = slugify(name, { lower: true });
    const updateData: Record<string, unknown> = { name, slug };

    if (parentSlug) {
      const parentExists = await Slug.findById(parentSlug);
      if (!parentExists) {
        return res.status(404).json({ result: "Fail", message: 'Parent Slug not found' });
      }
      updateData.parentSlug = parentSlug;
    }

    if (description !== undefined) updateData.description = description;
    if (innerSubSlugs !== undefined) updateData.innerSubSlugs = innerSubSlugs;
    if (status !== undefined) updateData.status = status;

    const updated = await SubSlug.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ result: "Fail", message: 'SubSlug not found' });
    }

    return res.json({ result: "Done", data: updated });
  } catch (err: unknown) {
    return res.status(500).json({ result: "Fail", message: (err as Error).message });
  }
};

export const SubSlugControllers = {
  createSubSlug,
  getAllSubSlugs,
  getSubSlugsByParent,
  addInnerSubSlug,
  updateSubSlug,
  deleteSubSlug,
};