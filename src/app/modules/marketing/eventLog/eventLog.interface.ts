/**
 * Supported front-facing user actions and interaction events.
 * Capturing these distinct event types allows the marketing analytics engine
 * to measure storefront engagement, track conversion funnels (from catalog browse
 * to inquiry or purchase), and evaluate external campaign effectiveness.
 */
export type TEventType =
  | 'pageView'
  | 'search'
  | 'categoryClick'
  | 'productClick'
  | 'inquiry'
  | 'whatsappClick'
  | 'callClick'
  | 'addToCart'
  | 'removeFromCart'
  | 'checkout'
  | 'purchase'
  | 'downloadBrochure'
  | 'catalogDownload'
  | 'vendorRegistration';

/**
 * Shape of a single event log entry stored in the database.
 * Preserves anonymous visitor behavior (via sessionId) as well as authenticated
 * user journeys (via userId), along with contextual page paths and event metadata.
 */
export interface IEventLog {
  _id?: string;
  sessionId?: string;
  userId?: string;
  eventType: TEventType;
  pageUrl?: string;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
}

