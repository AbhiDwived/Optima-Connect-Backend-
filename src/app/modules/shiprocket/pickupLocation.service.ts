import { addPickupAddress } from './shiprocket.service';
import { Seller } from '../seller/seller.model';

/**
 * Service: getOrCreatePickupLocation
 * Description: Lazily registers or retrieves a merchant's physical warehouse pickup location in Shiprocket.
 * Business Intent:
 *  - Couriers (Delhivery, BlueDart, Shadowfax, etc.) dispatched via Shiprocket require an
 *    exact registered pickup location nickname corresponding to the seller's physical warehouse.
 *  - If the seller has already registered a location (`seller.shiprocketPickupLocation`), it is reused.
 *  - Otherwise, this method constructs a unique location nickname (`seller_<sellerId>` max 36 chars),
 *    registers the merchant's physical street address with Shiprocket via `addPickupAddress`,
 *    and caches the nickname on the Seller profile for future dispatches.
 */
export const getOrCreatePickupLocation = async (seller: InstanceType<typeof Seller>): Promise<string> => {
  // If already registered and cached, return immediately
  if (seller.shiprocketPickupLocation) {
    return seller.shiprocketPickupLocation;
  }

  const address = seller.brand?.address;
  if (!address) {
    throw new Error(`Seller ${seller.userEmail} has no brand.address configured - cannot register a pickup location`);
  }

  // Shiprocket enforces a maximum 36-character length for pickup location nicknames
  const pickupLocationName = `seller_${seller._id.toString()}`.substring(0, 36);

  // Register the merchant's physical warehouse address with Shiprocket
  await addPickupAddress({
    pickup_location: pickupLocationName,
    name: seller.brand.name,
    email: seller.userEmail,
    phone: seller.brand.phone,
    address: address.streetAddress,
    address_2: '',
    city: address.city,
    state: address.state,
    country: 'India',
    pin_code: address.postalCode,
  });

  // Persist the registered nickname onto the Seller profile to avoid redundant API registrations
  seller.shiprocketPickupLocation = pickupLocationName;
  await seller.save();

  return pickupLocationName;
};

