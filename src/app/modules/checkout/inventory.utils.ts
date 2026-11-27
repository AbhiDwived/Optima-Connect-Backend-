
/**
 * Represents an item requiring stock reservation during order placement.
 */
export interface StockReservationItem {
	productId: string;
	quantity: number;
	name?: string;
}

/**
 * Tracks successfully reserved items so they can be rolled back if a later item fails.
 */
export interface ReservedStockEntry {
	productId: string;
	quantity: number;
}

/**
 * Minimal interface representing the Product model for atomic update operations.
 */
export interface ProductStockModel {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	updateOne(filter: any, update: any): Promise<{ matchedCount: number }>;
}

/**
 * Atomically reserves stock for all line items in an order.
 * 
 * Why this is needed:
 * - When an order contains multiple products, we must guarantee that ALL products have sufficient stock.
 * - If product #3 fails due to insufficient inventory after products #1 and #2 were already deducted,
 *   we must immediately roll back (restore) the quantities for #1 and #2 so inventory is not lost.
 */
export async function reserveStockWithRollback(
	items: StockReservationItem[],
	ProductModel: ProductStockModel
): Promise<ReservedStockEntry[]> {
	const reservedStock: ReservedStockEntry[] = [];

	try {
		for (const item of items) {
			const reserveResult = await ProductModel.updateOne(
				{ _id: item.productId, stockQuantity: { $gte: item.quantity } },
				{ $inc: { stockQuantity: -item.quantity } }
			);
			if (reserveResult.matchedCount === 0) {
				throw new Error(`Insufficient stock for "${item.name || item.productId}" — only a limited quantity is available.`);
			}
			reservedStock.push({ productId: item.productId.toString(), quantity: item.quantity });
		}
		return reservedStock;
	} catch (stockError) {
		await releaseReservedStock(reservedStock, ProductModel);
		throw stockError;
	}
}

/**
 * Restores previously reserved stock back to the inventory in case of checkout failures or order cancellation.
 */
export async function releaseReservedStock(
	reservedStock: ReservedStockEntry[],
	ProductModel: ProductStockModel
): Promise<void> {
	await Promise.all(
		reservedStock.map((r) => ProductModel.updateOne({ _id: r.productId }, { $inc: { stockQuantity: r.quantity } }))
	);
}

