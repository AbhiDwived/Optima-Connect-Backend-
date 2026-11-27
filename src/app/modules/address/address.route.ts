import express from 'express';
import { AddressController } from './address.controller';
import { auth } from '../../middlewares/auth';
import { USER_ROLE } from '../user/user.constants';

const router = express.Router();

// Add a new address for logged-in user, seller, or admin
router.post('/', auth(USER_ROLE.user, USER_ROLE.seller, USER_ROLE.admin), AddressController.createAddress);

// Get all addresses of logged-in user (default address shown first)
router.get('/', auth(USER_ROLE.user, USER_ROLE.seller, USER_ROLE.admin), AddressController.getUserAddresses);

// Update address by ID (only the address owner can update)
router.put('/:id', auth(USER_ROLE.user, USER_ROLE.seller, USER_ROLE.admin), AddressController.updateAddress);

// Delete address by ID (only the address owner can delete)
router.delete('/:id', auth(USER_ROLE.user, USER_ROLE.seller, USER_ROLE.admin), AddressController.deleteAddress);

// Set this address as default and remove default from other addresses
router.patch('/:id/default', auth(USER_ROLE.user, USER_ROLE.seller, USER_ROLE.admin), AddressController.setDefaultAddress);

export const AddressRoutes = router;