import crypto from "node:crypto";
import { and, count, eq, inArray } from "drizzle-orm";
import { db, publicUserSelect } from "~/core";
import { users } from "~/core/schema";
import {
	type ApplicationStatus,
	eventApplications,
} from "../schema/event-applications";
import { events } from "../schema/events";

/**
 * Applications to `application` events. The decision itself is core's review of
 * `events:application:<id>`; this table mirrors its outcome for the event page, the checkout and
 * the Applications tab. Server-only.
 */
export const applicationsService = {
	/** How many applications wait for a decision, per event (events without any are left out). */
	async countInReviewByEvent(
		eventIds: readonly string[],
	): Promise<Map<string, number>> {
		if (eventIds.length === 0) return new Map();
		const rows = await db
			.select({ eventId: eventApplications.eventId, total: count() })
			.from(eventApplications)
			.where(
				and(
					inArray(eventApplications.eventId, [...eventIds]),
					eq(eventApplications.status, "in_review"),
				),
			)
			.groupBy(eventApplications.eventId);
		return new Map(rows.map((r) => [r.eventId, Number(r.total)]));
	},

	/** The viewer's own application to an event, if any. */
	async getFor(eventId: string, userId: string) {
		const [row] = await db
			.select()
			.from(eventApplications)
			.where(
				and(
					eq(eventApplications.eventId, eventId),
					eq(eventApplications.userId, userId),
				),
			)
			.limit(1);
		return row;
	},

	async getById(id: string) {
		const [row] = await db
			.select()
			.from(eventApplications)
			.where(eq(eventApplications.id, id))
			.limit(1);
		return row;
	},

	/** A new application (one per person and event; a second one returns null). */
	async create(eventId: string, userId: string) {
		const [row] = await db
			.insert(eventApplications)
			.values({
				id: crypto.randomUUID(),
				eventId,
				userId,
				createdAt: new Date().toISOString(),
			})
			.onConflictDoNothing()
			.returning();
		return row ?? null;
	},

	/** Removes an application that could not be submitted for review (its answers were invalid). */
	async remove(id: string): Promise<void> {
		await db.delete(eventApplications).where(eq(eventApplications.id, id));
	},

	/**
	 * Records the review's outcome on an application still waiting; returns the row when it
	 * changed, undefined when it was decided before (the review handlers may run again).
	 */
	async decide(id: string, status: "accepted" | "rejected") {
		const [row] = await db
			.update(eventApplications)
			.set({ status, decidedAt: new Date().toISOString() })
			.where(
				and(
					eq(eventApplications.id, id),
					eq(eventApplications.status, "in_review"),
				),
			)
			.returning();
		return row;
	},

	async isAccepted(eventId: string, userId: string): Promise<boolean> {
		return (await this.getFor(eventId, userId))?.status === "accepted";
	},

	/** The user's own applications (event and status), for "My things". */
	async listByUser(userId: string) {
		return db
			.select({
				eventId: eventApplications.eventId,
				status: eventApplications.status,
			})
			.from(eventApplications)
			.where(eq(eventApplications.userId, userId));
	},

	/** An event's applications with the applicant's public profile, oldest first. */
	async listForEvent(eventId: string) {
		return db
			.select({
				id: eventApplications.id,
				status: eventApplications.status,
				createdAt: eventApplications.createdAt,
				decidedAt: eventApplications.decidedAt,
				user: publicUserSelect,
			})
			.from(eventApplications)
			.innerJoin(users, eq(users.id, eventApplications.userId))
			.where(eq(eventApplications.eventId, eventId))
			.orderBy(eventApplications.createdAt);
	},

	/** How many applications of the event are in each status. */
	async countByStatus(
		eventId: string,
	): Promise<Record<ApplicationStatus, number>> {
		const rows = await db
			.select({ status: eventApplications.status, total: count() })
			.from(eventApplications)
			.where(eq(eventApplications.eventId, eventId))
			.groupBy(eventApplications.status);
		const counts = { in_review: 0, accepted: 0, rejected: 0 };
		for (const r of rows) counts[r.status] = Number(r.total);
		return counts;
	},

	/** Where applications live, for the review queue: the event's scope and both names. */
	async locate(ids: readonly string[]) {
		if (ids.length === 0) return [];
		return db
			.select({
				id: eventApplications.id,
				eventId: eventApplications.eventId,
				scopeId: events.scopeId,
				eventTitle: events.title,
				name: users.name,
				familyName: users.familyName,
			})
			.from(eventApplications)
			.innerJoin(events, eq(events.id, eventApplications.eventId))
			.innerJoin(users, eq(users.id, eventApplications.userId))
			.where(inArray(eventApplications.id, [...ids]));
	},
};
