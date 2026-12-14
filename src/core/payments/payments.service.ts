import {
	and,
	count,
	desc,
	eq,
	inArray,
	lte,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import { db } from "~/core/db/connection";
import {
	type Payment,
	type PaymentRefund,
	type PaymentStatus,
	paymentEvents,
	paymentRefunds,
	payments,
} from "~/core/payments/schema";
import { publicUserSelect } from "~/core/users/public-user";
import { users } from "~/core/users/schema";

export type NewPayment = Omit<
	typeof payments.$inferInsert,
	"id" | "status" | "createdAt" | "updatedAt" | "paidAt"
>;

export interface PaymentFilter {
	moduleId?: string;
	status?: PaymentStatus;
}

/** The `payments` and `payment_events` tables (spec 4.7). Server-only. */
export const paymentsService = {
	async insert(data: NewPayment, now: Date = new Date()): Promise<Payment> {
		const iso = now.toISOString();
		const [row] = await db
			.insert(payments)
			.values({
				...data,
				id: crypto.randomUUID(),
				status: "pending",
				createdAt: iso,
				updatedAt: iso,
			})
			.returning();
		return row;
	},

	async delete(id: string): Promise<void> {
		await db.delete(payments).where(eq(payments.id, id));
	},

	async getById(id: string): Promise<Payment | undefined> {
		const [row] = await db.select().from(payments).where(eq(payments.id, id));
		return row;
	},

	async setProviderRef(id: string, providerRef: string): Promise<void> {
		await db.update(payments).set({ providerRef }).where(eq(payments.id, id));
	},

	/**
	 * The payment a provider event is about: by core's id when the provider carried it back,
	 * else by the provider's references. Only payments of that provider.
	 */
	async findForProviderEvent(
		provider: string,
		refs: {
			paymentId?: string | null;
			providerRef?: string | null;
			providerPaymentRef?: string | null;
		},
	): Promise<Payment | undefined> {
		const conditions: SQL[] = [];
		if (refs.paymentId) conditions.push(eq(payments.id, refs.paymentId));
		if (refs.providerRef)
			conditions.push(eq(payments.providerRef, refs.providerRef));
		if (refs.providerPaymentRef)
			conditions.push(eq(payments.providerPaymentRef, refs.providerPaymentRef));
		if (conditions.length === 0) return undefined;
		const [row] = await db
			.select()
			.from(payments)
			.where(and(eq(payments.provider, provider), or(...conditions)))
			.limit(1);
		return row;
	},

	/**
	 * Sets the new status if the row is still in `from` (another process may have moved it
	 * meanwhile); returns the updated row or undefined.
	 */
	async transition(
		id: string,
		from: PaymentStatus,
		set: {
			status: PaymentStatus;
			providerPaymentRef?: string | null;
			paidAt?: string;
		},
		now: Date,
	): Promise<Payment | undefined> {
		const [row] = await db
			.update(payments)
			.set({
				status: set.status,
				updatedAt: now.toISOString(),
				...(set.providerPaymentRef
					? { providerPaymentRef: set.providerPaymentRef }
					: {}),
				...(set.paidAt ? { paidAt: set.paidAt } : {}),
			})
			.where(and(eq(payments.id, id), eq(payments.status, from)))
			.returning();
		return row;
	},

	async hasEvent(paymentId: string, change: string): Promise<boolean> {
		const [row] = await db
			.select({ id: paymentEvents.id })
			.from(paymentEvents)
			.where(
				and(
					eq(paymentEvents.paymentId, paymentId),
					eq(paymentEvents.change, change),
				),
			);
		return row !== undefined;
	},

	/** Records a change once; a second record of the same (payment, change) is ignored. */
	async recordEvent(
		paymentId: string,
		change: string,
		providerEventId: string | null,
		now: Date,
	): Promise<void> {
		await db
			.insert(paymentEvents)
			.values({
				id: crypto.randomUUID(),
				paymentId,
				change,
				providerEventId,
				createdAt: now.toISOString(),
			})
			.onConflictDoNothing();
	},

	async eventsOf(paymentId: string) {
		return db
			.select()
			.from(paymentEvents)
			.where(eq(paymentEvents.paymentId, paymentId))
			.orderBy(paymentEvents.createdAt);
	},

	/** Unfinished checkouts past their expiry, oldest first. */
	async listStalePending(now: Date, limit = 100): Promise<Payment[]> {
		return db
			.select()
			.from(payments)
			.where(
				and(
					eq(payments.status, "pending"),
					lte(payments.expiresAt, now.toISOString()),
				),
			)
			.orderBy(payments.expiresAt)
			.limit(limit);
	},

	/** One page of payments for the root admin list, newest first, with the payer's public name. */
	async listForAdmin(
		filter: PaymentFilter,
		{ limit, offset }: { limit: number; offset: number },
	) {
		const conditions: SQL[] = [];
		if (filter.moduleId)
			conditions.push(eq(payments.moduleId, filter.moduleId));
		if (filter.status) conditions.push(eq(payments.status, filter.status));
		const where = conditions.length ? and(...conditions) : undefined;
		const [{ total }] = await db
			.select({ total: count() })
			.from(payments)
			.where(where);
		const rows = await db
			.select({
				id: payments.id,
				moduleId: payments.moduleId,
				kind: payments.kind,
				refId: payments.refId,
				status: payments.status,
				mode: payments.mode,
				provider: payments.provider,
				providerRef: payments.providerRef,
				amount: payments.amount,
				refundedAmount: payments.refundedAmount,
				currency: payments.currency,
				subjectRef: payments.subjectRef,
				createdAt: payments.createdAt,
				paidAt: payments.paidAt,
				cancelAt: payments.cancelAt,
				user: publicUserSelect,
			})
			.from(payments)
			.innerJoin(users, eq(users.id, payments.userId))
			.where(where)
			.orderBy(desc(payments.createdAt))
			.limit(limit)
			.offset(offset);
		return { rows, total };
	},

	/** Module ids that have payments (the admin filter). */
	async moduleIds(): Promise<string[]> {
		const rows = await db
			.selectDistinct({ moduleId: payments.moduleId })
			.from(payments)
			.orderBy(payments.moduleId);
		return rows.map((r) => r.moduleId);
	},

	/** Subscriptions: when a subscription canceled by its subscriber ends (null = it renews). */
	async setCancelAt(id: string, cancelAt: string | null): Promise<void> {
		await db.update(payments).set({ cancelAt }).where(eq(payments.id, id));
	},

	// ── Refunds ──────────────────────────────────────────────────────────────────────────

	async insertRefund(
		data: {
			paymentId: string;
			amount: number;
			keptFee?: number;
			status: "requested" | "done";
			providerRefundId?: string | null;
			data?: Record<string, unknown> | null;
			requestedBy?: string | null;
		},
		now: Date,
	): Promise<PaymentRefund> {
		const [row] = await db
			.insert(paymentRefunds)
			.values({
				id: crypto.randomUUID(),
				paymentId: data.paymentId,
				amount: data.amount,
				keptFee: data.keptFee ?? 0,
				status: data.status,
				providerRefundId: data.providerRefundId ?? null,
				data: data.data ?? null,
				requestedBy: data.requestedBy ?? null,
				createdAt: now.toISOString(),
			})
			.returning();
		return row;
	},

	async getRefund(id: string): Promise<PaymentRefund | undefined> {
		const [row] = await db
			.select()
			.from(paymentRefunds)
			.where(eq(paymentRefunds.id, id));
		return row;
	},

	async findRefundByProviderId(
		providerRefundId: string,
	): Promise<PaymentRefund | undefined> {
		const [row] = await db
			.select()
			.from(paymentRefunds)
			.where(eq(paymentRefunds.providerRefundId, providerRefundId));
		return row;
	},

	async setRefundProviderId(id: string, providerRefundId: string) {
		await db
			.update(paymentRefunds)
			.set({ providerRefundId })
			.where(eq(paymentRefunds.id, id));
	},

	/** The provider refused a refund core asked for: it never happened. */
	async markRefundFailed(id: string): Promise<void> {
		await db
			.update(paymentRefunds)
			.set({ status: "failed" })
			.where(
				and(eq(paymentRefunds.id, id), eq(paymentRefunds.status, "requested")),
			);
	},

	/** Requested (or failed: the provider refunded after all and reported it) → done. */
	async markRefundDone(id: string, now: Date): Promise<void> {
		await db
			.update(paymentRefunds)
			.set({ status: "done", doneAt: now.toISOString() })
			.where(
				and(
					eq(paymentRefunds.id, id),
					inArray(paymentRefunds.status, ["requested", "failed"]),
				),
			);
	},

	/** Minor units of the payment that are being or have been refunded (not failed ones). */
	async refundedOrRequested(paymentId: string): Promise<number> {
		const [row] = await db
			.select({
				total: sql<number>`coalesce(sum(${paymentRefunds.amount}), 0)`,
			})
			.from(paymentRefunds)
			.where(
				and(
					eq(paymentRefunds.paymentId, paymentId),
					inArray(paymentRefunds.status, ["requested", "done"]),
				),
			);
		return Number(row?.total ?? 0);
	},

	/**
	 * Sets the payment's refunded amount to the sum of its completed refunds and its status to
	 * `refunded` (all of it) or `partially_refunded`. Idempotent: it recomputes from the rows.
	 */
	async applyRefundTotals(
		paymentId: string,
		now: Date,
	): Promise<Payment | undefined> {
		const [{ total }] = await db
			.select({
				total: sql<number>`coalesce(sum(${paymentRefunds.amount}), 0)`,
			})
			.from(paymentRefunds)
			.where(
				and(
					eq(paymentRefunds.paymentId, paymentId),
					eq(paymentRefunds.status, "done"),
				),
			);
		const payment = await this.getById(paymentId);
		if (!payment) return undefined;
		const refunded = Number(total);
		const [row] = await db
			.update(payments)
			.set({
				refundedAmount: refunded,
				status: refunded >= payment.amount ? "refunded" : "partially_refunded",
				updatedAt: now.toISOString(),
			})
			.where(
				and(
					eq(payments.id, paymentId),
					inArray(payments.status, ["paid", "partially_refunded", "refunded"]),
				),
			)
			.returning();
		return row;
	},

	async refundsOf(paymentId: string): Promise<PaymentRefund[]> {
		return db
			.select()
			.from(paymentRefunds)
			.where(eq(paymentRefunds.paymentId, paymentId))
			.orderBy(paymentRefunds.createdAt);
	},

	async getByIds(ids: string[]): Promise<Payment[]> {
		if (ids.length === 0) return [];
		return db.select().from(payments).where(inArray(payments.id, ids));
	},
};
