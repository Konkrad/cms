import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, type PublicUser, publicUserColumns, usersService } from "~/core";
import { products } from "../schema/products";
import { tickets } from "../schema/tickets";
import { transactionItems } from "../schema/transaction-items";
import {
	type InsertTransaction,
	insertTransactionSchema,
	type PendingParticipants,
	type Transaction,
	type TransactionStatus,
	transactions,
} from "../schema/transactions";
import {
	CapacityError,
	type CapacityTx,
	claimPlaces,
	releaseHeld,
	sellHeld,
} from "./capacity";
import { type OwnTicket, ownTicketEventColumns } from "./tickets";

/** An order without who its tickets are for (participant emails stay server-side). */
export type TransactionSummary = Omit<Transaction, "participants">;

/** A purchase as its buyer sees it. */
export type OwnTransaction = TransactionSummary & {
	event: OwnTicket["event"];
	items: Array<
		typeof transactionItems.$inferSelect & {
			product: OwnTicket["product"];
		}
	>;
};

/** Order items a refund covers: how many of each line (by its id). */
export type RefundItems = Array<{ itemId: string; quantity: number }>;

/** A refund to apply to an order (from the payment's `onRefunded`). */
export interface OrderRefund {
	/** Core's refund id: each refund is applied once. */
	id: string;
	/** EUR. */
	amount: number;
	/** What was refunded; null = a refund made at the provider, or a full refund. */
	items: RefundItems | null;
	/** The payment is refunded in full: everything left on the order goes too. */
	full: boolean;
}

/** Moves an order from one of `from` to `to`; true when this call made the change. */
async function moveStatus(
	id: string,
	from: TransactionStatus[],
	to: TransactionStatus,
	extra: Partial<Pick<Transaction, "paymentDate">> = {},
): Promise<boolean> {
	const updated = await db
		.update(transactions)
		.set({ status: to, ...extra })
		.where(and(eq(transactions.id, id), inArray(transactions.status, from)))
		.returning({ id: transactions.id });
	return updated.length === 1;
}

/** An order's line items as place claims, inside a transaction. */
function itemsIn(tx: CapacityTx, id: string) {
	return tx
		.select({
			productId: transactionItems.productId,
			quantity: transactionItems.quantity,
		})
		.from(transactionItems)
		.where(eq(transactionItems.transactionId, id))
		.all();
}

function setStatus(
	tx: CapacityTx,
	id: string,
	status: TransactionStatus,
	paymentDate?: string,
): void {
	tx.update(transactions)
		.set(paymentDate ? { status, paymentDate } : { status })
		.where(eq(transactions.id, id))
		.run();
}

export const transactionsService = {
	async create(data: InsertTransaction): Promise<Transaction> {
		const validated = insertTransactionSchema.parse(data);
		const [transaction] = await db
			.insert(transactions)
			.values(validated as any)
			.returning();
		return transaction;
	},

	async getById(id: string): Promise<Transaction | undefined> {
		const [transaction] = await db
			.select()
			.from(transactions)
			.where(eq(transactions.id, id));
		return transaction;
	},

	/**
	 * A pending order for a paid checkout: its line items at the DB prices and who the
	 * tickets are for. Its places are held until the payment arrives, fails or expires;
	 * throws `CapacityError` (and stores nothing) when they are no longer free (#133).
	 */
	async createPending(data: {
		eventId: string;
		userId: string;
		items: Array<{ productId: string; quantity: number; unitPrice: number }>;
		participants: PendingParticipants[];
	}): Promise<Transaction> {
		const validated = insertTransactionSchema.parse({
			eventId: data.eventId,
			userId: data.userId,
			totalAmount: data.items.reduce(
				(sum, item) => sum + item.unitPrice * item.quantity,
				0,
			),
			transactionFee: 0,
			status: "pending",
			participants: data.participants,
		});
		const now = new Date().toISOString();
		return db.transaction((tx) => {
			claimPlaces(tx, data.items, "held");
			const transaction = tx
				.insert(transactions)
				.values(validated as any)
				.returning()
				.get();
			tx.insert(transactionItems)
				.values(
					data.items.map((item) => ({
						id: crypto.randomUUID(),
						transactionId: transaction.id,
						productId: item.productId,
						quantity: item.quantity,
						unitPrice: item.unitPrice,
						createdAt: now,
					})),
				)
				.run();
			return transaction;
		});
	},

	/** Removes a pending order whose checkout could not be created, and frees its places. */
	async deletePending(id: string): Promise<void> {
		db.transaction((tx) => {
			const pending = tx
				.select({ id: transactions.id })
				.from(transactions)
				.where(and(eq(transactions.id, id), eq(transactions.status, "pending")))
				.get();
			if (!pending) return;
			releaseHeld(tx, itemsIn(tx, id));
			tx.delete(transactionItems)
				.where(eq(transactionItems.transactionId, id))
				.run();
			tx.delete(transactions).where(eq(transactions.id, id)).run();
		});
	},

	async setPaymentId(id: string, paymentId: string): Promise<void> {
		await db
			.update(transactions)
			.set({ paymentId })
			.where(eq(transactions.id, id));
	},

	/** The order's line items. */
	async itemsOf(id: string) {
		return db
			.select()
			.from(transactionItems)
			.where(eq(transactionItems.transactionId, id));
	},

	/**
	 * The payment of an order arrived (#133). Pending → paid: its held places become sold.
	 * Canceled (a late payment after the checkout expired) → paid only while its places are
	 * still free; otherwise → refunded without tickets, and the caller refunds the money.
	 * `changed` says whether this call moved the order. Safe to repeat.
	 */
	async confirmPaid(
		id: string,
		now: Date,
	): Promise<{ outcome: "paid" | "refused"; changed: boolean }> {
		return db.transaction((tx) => {
			const order = tx
				.select({ status: transactions.status })
				.from(transactions)
				.where(eq(transactions.id, id))
				.get();
			if (!order) throw new Error(`Order ${id} not found`);
			if (order.status === "paid") return { outcome: "paid", changed: false };
			if (order.status === "refunded")
				return { outcome: "refused", changed: false };
			const items = itemsIn(tx, id);
			if (order.status === "pending") sellHeld(tx, items);
			else {
				try {
					claimPlaces(tx, items, "sold");
				} catch (error) {
					if (!(error instanceof CapacityError)) throw error;
					setStatus(tx, id, "refunded");
					return { outcome: "refused", changed: true };
				}
			}
			setStatus(tx, id, "paid", now.toISOString());
			return { outcome: "paid", changed: true };
		});
	},

	/** Pending → canceled (the checkout failed or expired); its held places are freed. */
	async cancelPending(id: string): Promise<boolean> {
		return db.transaction((tx) => {
			const moved = tx
				.update(transactions)
				.set({ status: "canceled" })
				.where(and(eq(transactions.id, id), eq(transactions.status, "pending")))
				.returning({ id: transactions.id })
				.all();
			if (moved.length === 0) return false;
			releaseHeld(tx, itemsIn(tx, id));
			return true;
		});
	},

	/**
	 * Applies a refund to a paid order, once per refund and all at once: the refunded items'
	 * unused tickets are canceled (newest first), their places freed (used tickets keep theirs)
	 * and the items' refunded quantities raised. A full refund covers everything left; the order
	 * becomes `refunded` when nothing is left, else stays `paid` with its refunded amount. A
	 * partial refund without items (made at the provider) only adds the amount. False when the
	 * refund was applied before or the order is not paid.
	 */
	async applyRefund(id: string, refund: OrderRefund): Promise<boolean> {
		return db.transaction((tx) => {
			const [order] = tx
				.select()
				.from(transactions)
				.where(eq(transactions.id, id))
				.all();
			if (!order || order.status !== "paid") return false;
			if (order.refundIds.includes(refund.id)) return false;
			const items = tx
				.select()
				.from(transactionItems)
				.where(eq(transactionItems.transactionId, id))
				.all();
			const requested = new Map(
				(refund.items ?? []).map((r) => [r.itemId, r.quantity]),
			);
			let left = 0;
			for (const item of items) {
				const open = item.quantity - item.refundedQuantity;
				const quantity = refund.full
					? open
					: Math.min(open, Math.max(0, requested.get(item.id) ?? 0));
				left += open - quantity;
				if (quantity <= 0) continue;
				const issued = tx
					.select({ id: tickets.id, scannedAt: tickets.scannedAt })
					.from(tickets)
					.where(
						and(
							eq(tickets.transactionId, id),
							eq(tickets.productId, item.productId),
						),
					)
					.all();
				let freed = quantity;
				if (issued.length > 0) {
					const unused = tx
						.select({ id: tickets.id })
						.from(tickets)
						.where(
							and(
								eq(tickets.transactionId, id),
								eq(tickets.productId, item.productId),
								isNull(tickets.scannedAt),
							),
						)
						.orderBy(desc(tickets.createdAt), desc(tickets.id))
						.limit(quantity)
						.all();
					if (unused.length > 0)
						tx.delete(tickets)
							.where(
								inArray(
									tickets.id,
									unused.map((t) => t.id),
								),
							)
							.run();
					freed = unused.length;
				}
				if (freed > 0)
					tx.update(products)
						.set({
							soldQuantity: sql`CASE WHEN ${products.soldQuantity} > ${freed} THEN ${products.soldQuantity} - ${freed} ELSE 0 END`,
						})
						.where(eq(products.id, item.productId))
						.run();
				tx.update(transactionItems)
					.set({ refundedQuantity: item.refundedQuantity + quantity })
					.where(eq(transactionItems.id, item.id))
					.run();
			}
			tx.update(transactions)
				.set({
					refundedAmount:
						Math.round((order.refundedAmount + refund.amount) * 100) / 100,
					refundIds: [...order.refundIds, refund.id],
					...(refund.full || left === 0 ? { status: "refunded" as const } : {}),
				})
				.where(eq(transactions.id, id))
				.run();
			return true;
		});
	},

	async getByEventId(eventId: string): Promise<Transaction[]> {
		return db
			.select()
			.from(transactions)
			.where(eq(transactions.eventId, eventId))
			.orderBy(desc(transactions.paymentDate));
	},

	/** The user's own completed (or refunded) purchases with an event summary and line items. */
	async getByUserId(userId: string): Promise<OwnTransaction[]> {
		const results = await db.query.transactions.findMany({
			where: { userId, status: { in: ["paid", "refunded"] } },
			columns: { participants: false },
			with: {
				event: { columns: ownTicketEventColumns },
				items: {
					with: { product: true },
				},
			},
			orderBy: { paymentDate: "desc" },
		});
		return results as OwnTransaction[];
	},

	/**
	 * PRIVATE: an event's orders with line items, status and the buyer's login email, for the
	 * admin transactions page only.
	 */
	async getByEventIdWithBuyerEmail(eventId: string): Promise<
		Array<
			TransactionSummary & {
				user: PublicUser & { email: string | null };
				items: Array<
					typeof transactionItems.$inferSelect & {
						product: typeof products.$inferSelect;
					}
				>;
			}
		>
	> {
		const results = await db.query.transactions.findMany({
			where: { eventId },
			columns: { participants: false },
			with: {
				user: { columns: publicUserColumns },
				items: {
					with: {
						product: true,
					},
				},
			},
			orderBy: { paymentDate: "desc" },
		});
		const emails = await usersService.getEmailsByIds([
			...new Set(results.map((r) => r.userId)),
		]);
		return results.map((r) => ({
			...r,
			user: { ...(r.user as PublicUser), email: emails.get(r.userId) ?? null },
		}));
	},
};
