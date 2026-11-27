/**
 * Minimal view of the `ret` object handed to a mongoose `toJSON` transform.
 * Only the keys that our transforms read or rewrite are declared; every
 * document type is structurally assignable to it.
 */
export type JsonTransformRet = {
	_id?: { toString(): string };
	id?: string;
	__v?: unknown;
	password?: unknown;
};

/** Extra date/collection keys rewritten by the checkout order transform. */
export type CheckoutJsonTransformRet = JsonTransformRet & {
	orderDate?: unknown;
	createdAt?: unknown;
	updatedAt?: unknown;
	items?: unknown;
};
