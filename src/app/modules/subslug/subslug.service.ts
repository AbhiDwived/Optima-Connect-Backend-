import { TSubSlug } from './subslug.interface';
import SubSlug from './subslug.model';

/**
 * Persist a new SubSlug document in the database.
 */
const createSubSlugIntoDB = async (payload: TSubSlug) => {
  const result = await SubSlug.create(payload);
  return result;
};

/**
 * Retrieve all SubSlugs across the catalog.
 * Populates parentSlug (name, slug) and author user details (name, email).
 */
const getAllSubSlugsFromDB = async () => {
  const result = await SubSlug.find()
    .populate('parentSlug', 'name slug')
    .populate('createdBy', 'name email');
  return result;
};

/**
 * Retrieve all SubSlugs belonging to a specific parent Slug ID.
 * Used for building dynamic sub-category navigation dropdowns and faceted filters.
 */
const getSubSlugsByParentFromDB = async (parentSlugId: string) => {
  const result = await SubSlug.find({ parentSlug: parentSlugId })
    .populate('parentSlug', 'name slug')
    .populate('createdBy', 'name email');
  return result;
};

/**
 * Fetch a single SubSlug by its MongoDB document ID.
 * Returns the document populated with parent slug and author references.
 */
const getSingleSubSlugFromDB = async (id: string) => {
  const result = await SubSlug.findById(id)
    .populate('parentSlug', 'name slug')
    .populate('createdBy', 'name email');
  return result;
};

/**
 * Update an existing SubSlug node by ID with partial attributes.
 * Runs schema validators and returns the updated document.
 */
const updateSubSlugIntoDB = async (id: string, payload: Partial<TSubSlug>) => {
  const result = await SubSlug.findByIdAndUpdate(id, payload, {
    new: true,
    runValidators: true,
  });
  return result;
};

/**
 * Permanently delete a SubSlug document from the database.
 */
const deleteSubSlugFromDB = async (id: string) => {
  const result = await SubSlug.findByIdAndDelete(id);
  return result;
};

export const SubSlugServices = {
  createSubSlugIntoDB,
  getAllSubSlugsFromDB,
  getSubSlugsByParentFromDB,
  getSingleSubSlugFromDB,
  updateSubSlugIntoDB,
  deleteSubSlugFromDB,
};