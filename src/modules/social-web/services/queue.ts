import type { MessageQueue, MessageQueueEnqueueOptions } from "@fedify/fedify";
import { asc, eq, lte, sql } from "drizzle-orm";
import { db } from "~/core";
import { socialWebQueue } from "../schema";

/** A drain takes at most this many messages; the rest waits for the next run. */
const DRAIN_BATCH = 200;
/** A message whose processing keeps throwing is dropped after this many tries. */
const MAX_FAILURES = 5;

/**
 * Fedify's outgoing queue on the site's database. Fedify is built with
 * `manuallyStartQueue`, so `listen` never runs: the `federation` schedule drains due messages
 * with `drain` (Fedify's own retry policy re-enqueues failed deliveries with a delay).
 */
export class DbMessageQueue implements MessageQueue {
	readonly nativeRetrial = false;

	async enqueue(
		message: unknown,
		options?: MessageQueueEnqueueOptions,
	): Promise<void> {
		const delayMs = options?.delay?.total({ unit: "millisecond" }) ?? 0;
		const now = Date.now();
		await db.insert(socialWebQueue).values({
			id: crypto.randomUUID(),
			message: message as object,
			deliverAfter: new Date(now + Math.max(0, delayMs)).toISOString(),
			createdAt: new Date(now).toISOString(),
		});
	}

	listen(): Promise<void> {
		// Manual draining only (see the class comment).
		return Promise.resolve();
	}

	/** Processes the due messages, oldest first; returns how many were handled. */
	async drain(handle: (message: unknown) => Promise<void>): Promise<number> {
		const due = await db
			.select()
			.from(socialWebQueue)
			.where(lte(socialWebQueue.deliverAfter, new Date().toISOString()))
			.orderBy(asc(socialWebQueue.deliverAfter))
			.limit(DRAIN_BATCH);
		let handled = 0;
		for (const row of due) {
			// Claim it: another instance draining at the same time skips it.
			const claimed = await db
				.delete(socialWebQueue)
				.where(eq(socialWebQueue.id, row.id))
				.returning({ id: socialWebQueue.id });
			if (!claimed.length) continue;
			try {
				await handle(row.message);
				handled++;
			} catch (error) {
				if (row.failures + 1 < MAX_FAILURES) {
					await db.insert(socialWebQueue).values({
						...row,
						failures: row.failures + 1,
						deliverAfter: new Date(Date.now() + 60_000).toISOString(),
					});
				} else {
					console.error("[social-web] dropping queued message", error);
				}
			}
		}
		return handled;
	}

	async size(): Promise<number> {
		const [row] = await db
			.select({ n: sql<number>`count(*)` })
			.from(socialWebQueue);
		return row?.n ?? 0;
	}
}
