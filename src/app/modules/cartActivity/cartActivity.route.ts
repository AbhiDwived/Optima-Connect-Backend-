import express from 'express';
import authenticate from '../../middlewares/authenticate';
import { handlePingCartActivity } from './cartActivity.controller';

const router = express.Router();

// Pings and updates the cart interaction timestamp for the logged-in user. Requires authentication.
router.post('/ping', authenticate, handlePingCartActivity);

export const CartActivityRoutes = router;
