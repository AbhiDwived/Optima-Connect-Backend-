import { z } from 'zod';

/**
 * Zod validation schema for capturing front-facing telemetry events.
 * 
 * Rules:
 * - 'eventType': Must be one of the known supported interaction types.
 * - 'sessionId' & 'userId': Optional identifiers to associate events with anonymous or logged-in users.
 * - 'pageUrl': Optional path or full URL of where the interaction took place.
 * - 'metadata': Optional key-value object containing contextual details (e.g. search term, item SKU).
 */
const trackEventValidationSchema = z.object({
  body: z.object({
    eventType: z.enum([
      'pageView',
      'search',
      'categoryClick',
      'productClick',
      'inquiry',
      'whatsappClick',
      'callClick',
      'addToCart',
      'removeFromCart',
      'checkout',
      'purchase',
      'downloadBrochure',
      'catalogDownload',
      'vendorRegistration',
    ]),
    sessionId: z.string().optional(),
    userId: z.string().optional(),
    pageUrl: z.string().optional(),
    metadata: z.record(z.any()).optional(),
  }),
});

export const EventLogValidation = {
  trackEventValidationSchema,
};

