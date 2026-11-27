import { TAddress } from './address.interface';
import { Address } from './address.model';
import { User } from '../user/user.model';
import { normalizePhoneE164 } from '../../utils/phone';

/**
 * If user signed up with Google and has no phone number,
 * copy this address phone number to their user profile.
 * Errors are ignored so address creation does not fail if profile update fails.
 */
const syncUserPhoneIfMissing = async (userId?: string, phone?: string) => {
  if (!userId || !phone) return;
  try {
    const user = await User.findById(userId);
    if (user && (!user.phone || ['Not provided', 'google-auth'].includes(user.phone))) {
      user.phone = normalizePhoneE164(phone);
      await user.save();
    }
  } catch  {
    // Non-fatal background sync: failure here should not block address saving
  }
};

const createAddress = async (payload: TAddress) => {
  // If this new address is default, remove default status from all other addresses of this user
  if (payload.isDefault) {
    await Address.updateMany(
      { userId: payload.userId },
      { isDefault: false }
    );
  }

  const result = await Address.create(payload);

  await syncUserPhoneIfMissing(payload.userId, payload.phone);

  return result;
};

const getUserAddresses = async (userId: string) => {
  // Return all addresses of this user. Show default address first, then newest addresses
  const result = await Address.find({ userId }).sort({ isDefault: -1, createdAt: -1 });
  return result;
};

const updateAddress = async (id: string, userId: string, payload: Partial<TAddress>) => {
  // If setting this address as default, remove default from other addresses of this user
  if (payload.isDefault) {
    await Address.updateMany(
      { userId, _id: { $ne: id } },
      { isDefault: false }
    );
  }

  // Check both address ID and userId so a user cannot edit someone else's address
  const result = await Address.findOneAndUpdate(
    { _id: id, userId },
    payload,
    { new: true }
  );

  if (payload.phone) {
    await syncUserPhoneIfMissing(userId, payload.phone);
  }

  return result;
};

const deleteAddress = async (id: string, userId: string) => {
  // Delete address only if it belongs to this logged-in user
  const result = await Address.findOneAndDelete({ _id: id, userId });
  return result;
};

const setDefaultAddress = async (id: string, userId: string) => {
  // Remove default status from all user addresses, then set this address as default
  await Address.updateMany({ userId }, { isDefault: false });
  const result = await Address.findOneAndUpdate(
    { _id: id, userId },
    { isDefault: true },
    { new: true }
  );
  return result;
};

export const AddressServices = {
  createAddress,
  getUserAddresses,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
};