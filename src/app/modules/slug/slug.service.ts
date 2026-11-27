import { TSlug } from './slug.interface';
import Slug from './slug.model';

/**
 * Persist a new catalog taxonomy slug document in the database.
 * Used when establishing new navigation routes or search hierarchy nodes.
 */
const createSlugIntoDB = async (payload: TSlug) => {
  const result = await Slug.create(payload);
  return result;
};

/**
 * Retrieve all taxonomy slugs from the database with author user details.
 * Populates author's name and email for administrative auditing.
 */
const getAllSlugsFromDB = async () => {
  const result = await Slug.find().populate('createdBy', 'name email');
  return result;
};

/**
 * Fetch a single taxonomy slug by its unique MongoDB document ID.
 * Returns the slug document populated with author reference fields.
 */
const getSingleSlugFromDB = async (id: string) => {
  const result = await Slug.findById(id).populate('createdBy', 'name email');
  return result;
};

/**
 * Update an existing taxonomy slug node by ID with partial attributes.
 * Runs schema validators and returns the modified document.
 */
const updateSlugIntoDB = async (id: string, payload: Partial<TSlug>) => {
  const result = await Slug.findByIdAndUpdate(id, payload, {
    new: true,
    runValidators: true,
  });
  return result;
};

/**
 * Permanently remove a taxonomy slug document from the database.
 */
const deleteSlugFromDB = async (id: string) => {
  const result = await Slug.findByIdAndDelete(id);
  return result;
};

export const SlugServices = {
  createSlugIntoDB,
  getAllSlugsFromDB,
  getSingleSlugFromDB,
  updateSlugIntoDB,
  deleteSlugFromDB,
};