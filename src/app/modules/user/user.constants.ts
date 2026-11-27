
/**
 * Role-Based Access Control (RBAC) Constants
 * 
 * Defines the canonical user roles recognized across the platform.
 * 
 * Hierarchy & Responsibilities:
 * - `admin`: Superuser and platform staff with unrestricted access to catalogs,
 *   financial settlements, tax configuration, orders, audit logs, and user management.
 * - `user`: Regular retail and B2B commercial buyers who can browse, purchase, review,
 *   and track orders.
 * - `seller`: Verified vendor partners authorized to publish listings, manage stock,
 *   request Shiprocket couriers, and view sales performance metrics.
 * - `marketing`: Specialized growth and marketing staff with access to SEO tools,
 *   promotional campaigns, lead pipelines, customer segments, and site diagnostics.
 */
export const USER_ROLE = {
	admin: 'admin',
	user: 'user',
	seller: 'seller',
	marketing: 'marketing',
} as const;

