import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "~/core";
import {
	type EventCost,
	type EventCostCategory,
	eventCosts,
} from "../schema/event-costs";
import { transactionItems } from "../schema/transaction-items";
import { transactions } from "../schema/transactions";

/** Cents-safe sum of EUR amounts. */
const sum = (amounts: readonly number[]) =>
	Math.round(amounts.reduce((total, a) => total + a * 100, 0)) / 100;

/** Income of these events: what paid orders brought in, in EUR. */
async function incomeOf(eventIds: readonly string[]): Promise<number> {
	if (!eventIds.length) return 0;
	const [row] = await db
		.select({
			total: sql<
				number | null
			>`sum(${transactionItems.quantity} * ${transactionItems.unitPrice})`,
		})
		.from(transactionItems)
		.innerJoin(
			transactions,
			eq(transactions.id, transactionItems.transactionId),
		)
		.where(
			and(
				inArray(transactions.eventId, [...eventIds]),
				eq(transactions.status, "paid"),
			),
		);
	return sum([row?.total ?? 0]);
}

/** An event's cost report (#117): what was spent on it, next to what its tickets brought in. */
export const eventCostsService = {
	async list(eventId: string): Promise<EventCost[]> {
		return db
			.select()
			.from(eventCosts)
			.where(eq(eventCosts.eventId, eventId))
			.orderBy(asc(eventCosts.createdAt), asc(eventCosts.id));
	},

	async add(input: {
		eventId: string;
		category: EventCostCategory;
		description: string;
		amount: number;
		createdBy: string;
	}): Promise<EventCost> {
		const [row] = await db
			.insert(eventCosts)
			.values({
				id: crypto.randomUUID(),
				...input,
				amount: sum([input.amount]),
				createdAt: new Date().toISOString(),
			})
			.returning();
		return row;
	},

	/** Removes one cost of this event (false when it is not this event's). */
	async remove(eventId: string, costId: string): Promise<boolean> {
		const removed = await db
			.delete(eventCosts)
			.where(and(eq(eventCosts.id, costId), eq(eventCosts.eventId, eventId)))
			.returning({ id: eventCosts.id });
		return removed.length > 0;
	},

	/** Income from paid orders, reported costs and what is left, for one event or many. */
	async totals(eventIds: readonly string[]): Promise<{
		income: number;
		costs: number;
		balance: number;
		eventsWithCosts: number;
	}> {
		if (!eventIds.length)
			return { income: 0, costs: 0, balance: 0, eventsWithCosts: 0 };
		const [income, costRows] = await Promise.all([
			incomeOf(eventIds),
			db
				.select({ eventId: eventCosts.eventId, amount: eventCosts.amount })
				.from(eventCosts)
				.where(inArray(eventCosts.eventId, [...eventIds])),
		]);
		const costs = sum(costRows.map((r) => r.amount));
		return {
			income,
			costs,
			balance: sum([income, -costs]),
			eventsWithCosts: new Set(costRows.map((r) => r.eventId)).size,
		};
	},
};
