/**
 * Places a product takes from its capacity pool: sold (paid and free orders) plus held (unpaid
 * checkouts, #133). Client-safe.
 */
export function placesTaken(product: {
	soldQuantity?: number | null;
	heldQuantity?: number | null;
}): number {
	return (product.soldQuantity ?? 0) + (product.heldQuantity ?? 0);
}

/** Places taken in a capacity pool by all its products. */
export function groupPlacesTaken(
	products:
		| ReadonlyArray<{
				soldQuantity?: number | null;
				heldQuantity?: number | null;
		  }>
		| null
		| undefined,
): number {
	return (products ?? []).reduce((sum, p) => sum + placesTaken(p), 0);
}
