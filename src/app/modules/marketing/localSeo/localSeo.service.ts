import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { LocalListing } from './localSeo.model';
import { ILocalListing } from './localSeo.interface';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { TrashService } from '../trash/trash.service';

/**
 * Creates a new directory listing or citation record in the database and records an activity log entry.
 *
 * @param payload - Directory listing properties (platform, name, NAP info, reviews)
 * @param userId - ID of the creating user
 * @param userName - Name or email of the creating user for audit logs
 * @returns The newly created LocalListing document
 */
const createListing = async (
  payload: Partial<ILocalListing>,
  userId?: string,
  userName?: string
): Promise<ILocalListing> => {
  const listing = await LocalListing.create({
    ...payload,
    ...(userId && { createdBy: userId, updatedBy: userId }),
  });
  await ActivityLogService.logActivity({
    module: 'local-seo',
    action: 'created',
    entityType: 'localListing',
    entityId: listing._id?.toString(),
    summary: `Added local listing "${listing.name}" (${listing.platform})`,
    actorId: userId,
    actorName: userName,
  });
  return listing;
};

/**
 * Retrieves all tracked directory listings ordered newest first.
 *
 * @returns Array of LocalListing documents
 */
const getAllListings = async (): Promise<ILocalListing[]> => {
  return await LocalListing.find().sort({ createdAt: -1 });
};

/**
 * Updates an existing local directory listing.
 *
 * @param id - Listing MongoDB document ID
 * @param payload - Updated listing fields
 * @param userId - ID of modifying user
 * @param userName - Name of modifying user
 * @returns The updated LocalListing document
 */
const updateListing = async (
  id: string,
  payload: Partial<ILocalListing>,
  userId?: string,
  userName?: string
): Promise<ILocalListing> => {
  const listing = await LocalListing.findById(id);
  if (!listing) {
    throw new AppError(httpStatus.NOT_FOUND, 'Local listing not found');
  }
  Object.assign(listing, payload, userId && { updatedBy: userId });
  await listing.save();
  await ActivityLogService.logActivity({
    module: 'local-seo',
    action: 'updated',
    entityType: 'localListing',
    entityId: listing._id?.toString(),
    summary: `Updated local listing "${listing.name}"`,
    actorId: userId,
    actorName: userName,
  });
  return listing;
};

/**
 * Moves a local listing to Trash before deleting from the active collection.
 * Protects against accidental deletion of directory citations.
 *
 * @param id - Listing MongoDB document ID
 * @param userId - ID of deleting user
 * @param userName - Name of deleting user
 */
const deleteListing = async (id: string, userId?: string, userName?: string): Promise<void> => {
  const listing = await LocalListing.findById(id);
  if (!listing) {
    throw new AppError(httpStatus.NOT_FOUND, 'Local listing not found');
  }
  await TrashService.moveToTrash(
    'localListing',
    listing.name,
    listing.toObject() as unknown as Record<string, unknown>,
    userId,
    userName
  );
  await LocalListing.findByIdAndDelete(id);
  await ActivityLogService.logActivity({
    module: 'local-seo',
    action: 'deleted',
    entityType: 'localListing',
    entityId: id,
    summary: `Moved local listing "${listing.name}" to Trash`,
    actorId: userId,
    actorName: userName,
  });
};

/**
 * Computes high-level overview metrics across all tracked local directory listings:
 * - gbpVerified: Verification status of the Google Business Profile entry
 * - napIssues: Count of directories exhibiting Name, Address, or Phone discrepancies
 * - totalReviews: Aggregate review count across all citations
 * - citationCoverage: Percentage of listings with verified consistent NAP details
 *
 * @returns Summary KPIs object
 */
const getSummary = async () => {
  const listings = await LocalListing.find();
  const gbp = listings.find((l) => l.platform.toLowerCase().includes('google business'));
  const napIssues = listings.filter((l) => l.napStatus === 'inconsistent').length;
  const totalReviews = listings.reduce((sum, l) => sum + (l.reviewCount ?? 0), 0);
  const citationCoverage = listings.length
    ? Math.round((listings.filter((l) => l.napStatus === 'consistent').length / listings.length) * 100)
    : 0;

  return {
    gbpVerified: gbp?.isGbpVerified ?? false,
    napIssues,
    totalReviews,
    citationCoverage,
  };
};

export const LocalSeoService = {
  createListing,
  getAllListings,
  updateListing,
  deleteListing,
  getSummary,
};

