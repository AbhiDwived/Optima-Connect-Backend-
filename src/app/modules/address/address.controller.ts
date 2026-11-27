import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { AddressServices } from './address.service';

// Create a new address for the logged-in user (uses req.user._id)
const createAddress = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const result = await AddressServices.createAddress({ ...req.body, userId });

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Address created successfully',
    data: result,
  });
});

// Get all saved addresses of the logged-in user
const getUserAddresses = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const result = await AddressServices.getUserAddresses(userId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Addresses retrieved successfully',
    data: result,
  });
});

// Update address by ID. Only the address owner can update it
const updateAddress = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?._id;
  const result = await AddressServices.updateAddress(id, userId, req.body);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Address updated successfully',
    data: result,
  });
});

// Delete address by ID. Only the address owner can delete it
const deleteAddress = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?._id;
  const result = await AddressServices.deleteAddress(id, userId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Address deleted successfully',
    data: result,
  });
});

// Make this address the default address for the logged-in user
const setDefaultAddress = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?._id;
  const result = await AddressServices.setDefaultAddress(id, userId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Default address updated successfully',
    data: result,
  });
});

export const AddressController = {
  createAddress,
  getUserAddresses,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
};