/**
 * Minimal shapes read by the multi-tenant access guards (`assertCanAccessOrder`,
 * `assertCanAccessReturn`). Concrete mongoose documents and the authenticated
 * `req.user` are structurally assignable to these.
 */

/** Authenticated caller as attached to the request by the auth middleware. */
export interface AccessRequestUser {
	_id?: { toString(): string };
	role?: string;
	email?: string;
}

/** An order (checkout) document, reduced to the fields the ownership check reads. */
export interface AccessibleOrder {
	userId?: { toString(): string } | null;
	items?: Array<{ sellerEmail?: string }>;
}

/** A return/RMA document, reduced to the fields the ownership check reads. */
export interface AccessibleReturn {
	userId?: { toString(): string } | null;
	sellerId?: unknown;
}
