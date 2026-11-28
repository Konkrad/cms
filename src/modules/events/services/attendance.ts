import crypto, { randomBytes } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { db, publicUserSelect } from "~/core";
import { users } from "~/core/schema";
import {
	type AttendanceSource,
	eventAttendance,
	eventJoinLinks,
} from "../schema/event-attendance";
import { eventOrganizers } from "../schema/event-organizers";
import { events } from "../schema/events";
import { participationStatus } from "../schema/participation-status";
import { ticketParticipants } from "../schema/ticket-participants";
import { tickets } from "../schema/tickets";

/**
 * Who signed up for an event, who took part, their personal join links, and the event's
 * organisers. Server-only.
 *
 * A **person** is an account (`userId`) or a ticket's companion without an account
 * (`ticketParticipantId`). Signed up = said "yes", or is on one of the event's tickets (as a
 * participant, or as the buyer of a ticket that names nobody).
 */
export type PersonRef =
	| { userId: string; ticketParticipantId?: null }
	| { userId?: null; ticketParticipantId: string };

/** How a person counts as having come: scanned at the door, joined online, marked by hand. */
export type CameVia = "scan" | AttendanceSource;

export interface SignedUpPerson {
	/** Stable key for forms: `u:<userId>` or `p:<ticketParticipantId>`. */
	key: string;
	userId: string | null;
	ticketParticipantId: string | null;
	name: string;
	/** On a ticket (else signed up by saying "yes"). */
	hasTicket: boolean;
	cameVia: CameVia | null;
}

export function personKey(person: PersonRef): string {
	return person.userId
		? `u:${person.userId}`
		: `p:${person.ticketParticipantId}`;
}

export function parsePersonKey(key: string): PersonRef | null {
	const [kind, id] = [key.slice(0, 2), key.slice(2)];
	if (!id) return null;
	if (kind === "u:") return { userId: id };
	if (kind === "p:") return { ticketParticipantId: id };
	return null;
}

const personWhere = (
	table: typeof eventAttendance | typeof eventJoinLinks,
	eventId: string,
	person: PersonRef,
) =>
	and(
		eq(table.eventId, eventId),
		person.userId
			? eq(table.userId, person.userId)
			: eq(table.ticketParticipantId, person.ticketParticipantId as string),
	);

export const attendanceService = {
	/**
	 * Everyone signed up for an event, with how they came (if they did): ticket participants
	 * (accounts and companions without one), buyers of tickets that name nobody, and people who
	 * said "yes". Names are public names (or the name written on the ticket for companions).
	 */
	async signedUp(eventId: string): Promise<SignedUpPerson[]> {
		const [ticketRows, yesRows, attended] = await Promise.all([
			db
				.select({
					ticketId: tickets.id,
					scannedAt: tickets.scannedAt,
					buyerId: tickets.buyerId,
					participantId: ticketParticipants.id,
					participantUserId: ticketParticipants.userId,
					participantName: ticketParticipants.name,
				})
				.from(tickets)
				.leftJoin(
					ticketParticipants,
					eq(ticketParticipants.ticketId, tickets.id),
				)
				.where(eq(tickets.eventId, eventId)),
			db
				.select({ userId: participationStatus.userId })
				.from(participationStatus)
				.where(
					and(
						eq(participationStatus.eventId, eventId),
						eq(participationStatus.status, "yes"),
					),
				),
			db
				.select({
					userId: eventAttendance.userId,
					ticketParticipantId: eventAttendance.ticketParticipantId,
					source: eventAttendance.source,
				})
				.from(eventAttendance)
				.where(eq(eventAttendance.eventId, eventId)),
		]);

		const people = new Map<string, SignedUpPerson>();
		const add = (
			person: PersonRef,
			fields: { name?: string; hasTicket: boolean; scanned: boolean },
		) => {
			const key = personKey(person);
			const existing = people.get(key);
			people.set(key, {
				key,
				userId: person.userId ?? null,
				ticketParticipantId: person.ticketParticipantId ?? null,
				name: existing?.name || fields.name || "",
				hasTicket: (existing?.hasTicket ?? false) || fields.hasTicket,
				cameVia:
					existing?.cameVia === "scan" || fields.scanned
						? "scan"
						: (existing?.cameVia ?? null),
			});
		};
		for (const row of ticketRows) {
			const scanned = !!row.scannedAt;
			if (!row.participantId)
				add({ userId: row.buyerId }, { hasTicket: true, scanned });
			else if (row.participantUserId)
				add({ userId: row.participantUserId }, { hasTicket: true, scanned });
			else
				add(
					{ ticketParticipantId: row.participantId },
					{ name: row.participantName ?? "", hasTicket: true, scanned },
				);
		}
		for (const row of yesRows)
			add({ userId: row.userId }, { hasTicket: false, scanned: false });
		for (const row of attended) {
			const person: PersonRef | null = row.userId
				? { userId: row.userId }
				: row.ticketParticipantId
					? { ticketParticipantId: row.ticketParticipantId }
					: null;
			if (!person) continue;
			const existing = people.get(personKey(person));
			if (existing && existing.cameVia !== "scan")
				existing.cameVia = row.source;
		}

		// Public names of the accounts.
		const userIds = [...people.values()].flatMap((p) =>
			p.userId ? [p.userId] : [],
		);
		const names = userIds.length
			? await db
					.select(publicUserSelect)
					.from(users)
					.where(inArray(users.id, userIds))
			: [];
		const nameOf = new Map(
			names.map((u) => [u.id, `${u.name} ${u.familyName}`.trim()]),
		);
		for (const p of people.values())
			if (p.userId) p.name = nameOf.get(p.userId) ?? p.name;
		return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
	},

	/**
	 * The people on these tickets (participants, or the buyer of a ticket that names nobody),
	 * with the name on the ticket (the buyer's public name otherwise), for the confirmation email.
	 */
	async peopleOnTickets(
		ticketIds: readonly string[],
	): Promise<Array<{ person: PersonRef; name: string }>> {
		if (ticketIds.length === 0) return [];
		const rows = await db
			.select({
				buyerId: tickets.buyerId,
				buyerName: users.name,
				buyerFamilyName: users.familyName,
				participantId: ticketParticipants.id,
				participantUserId: ticketParticipants.userId,
				participantName: ticketParticipants.name,
			})
			.from(tickets)
			.innerJoin(users, eq(users.id, tickets.buyerId))
			.leftJoin(ticketParticipants, eq(ticketParticipants.ticketId, tickets.id))
			.where(inArray(tickets.id, [...ticketIds]));
		const seen = new Map<string, { person: PersonRef; name: string }>();
		for (const r of rows) {
			const person: PersonRef = !r.participantId
				? { userId: r.buyerId }
				: r.participantUserId
					? { userId: r.participantUserId }
					: { ticketParticipantId: r.participantId };
			const name = r.participantId
				? (r.participantName ?? "")
				: `${r.buyerName} ${r.buyerFamilyName}`.trim();
			seen.set(personKey(person), { person, name });
		}
		return [...seen.values()];
	},

	/** Is this person signed up for the event? */
	async isSignedUp(eventId: string, person: PersonRef): Promise<boolean> {
		return (await this.signedUp(eventId)).some(
			(p) => p.key === personKey(person),
		);
	},

	/** Count the person as having taken part (idempotent; keeps an earlier record). */
	async record(
		eventId: string,
		person: PersonRef,
		source: AttendanceSource,
		markedBy: string | null = null,
	): Promise<void> {
		await db
			.insert(eventAttendance)
			.values({
				id: crypto.randomUUID(),
				eventId,
				userId: person.userId ?? null,
				ticketParticipantId: person.ticketParticipantId ?? null,
				source,
				markedBy,
				createdAt: new Date().toISOString(),
			})
			.onConflictDoNothing();
	},

	/** Undo a join or a manual mark (a scanned ticket stays scanned). */
	async unmark(eventId: string, person: PersonRef): Promise<void> {
		await db
			.delete(eventAttendance)
			.where(personWhere(eventAttendance, eventId, person));
	},

	/**
	 * Accounts that took part in these events through their link or a manual mark (scanned
	 * tickets are read from the tickets), with the event, for statistics, photos and badges.
	 */
	async recordsForEvents(eventIds: readonly string[]): Promise<
		Array<{
			eventId: string;
			userId: string | null;
			ticketParticipantId: string | null;
		}>
	> {
		if (eventIds.length === 0) return [];
		return db
			.select({
				eventId: eventAttendance.eventId,
				userId: eventAttendance.userId,
				ticketParticipantId: eventAttendance.ticketParticipantId,
			})
			.from(eventAttendance)
			.where(inArray(eventAttendance.eventId, [...eventIds]));
	},

	/** Events (ids) these accounts took part in through their link or a manual mark. */
	async recordsForUsers(
		userIds: readonly string[],
	): Promise<Array<{ eventId: string; userId: string }>> {
		if (userIds.length === 0) return [];
		return (
			await db
				.select({
					eventId: eventAttendance.eventId,
					userId: eventAttendance.userId,
				})
				.from(eventAttendance)
				.where(
					and(
						inArray(eventAttendance.userId, [...userIds]),
						isNotNull(eventAttendance.userId),
					),
				)
		).flatMap((r) =>
			r.userId ? [{ eventId: r.eventId, userId: r.userId }] : [],
		);
	},

	/** Did this account take part in the event (scanned ticket, joined, or marked)? */
	async hasAttended(eventId: string, userId: string): Promise<boolean> {
		const [record] = await db
			.select({ id: eventAttendance.id })
			.from(eventAttendance)
			.where(
				and(
					eq(eventAttendance.eventId, eventId),
					eq(eventAttendance.userId, userId),
				),
			)
			.limit(1);
		if (record) return true;
		const [scanned] = await db
			.select({ id: tickets.id })
			.from(tickets)
			.leftJoin(ticketParticipants, eq(ticketParticipants.ticketId, tickets.id))
			.where(
				and(
					eq(tickets.eventId, eventId),
					isNotNull(tickets.scannedAt),
					// On the ticket as a participant, or the buyer of a ticket naming nobody.
					or(
						eq(ticketParticipants.userId, userId),
						and(isNull(ticketParticipants.id), eq(tickets.buyerId, userId)),
					),
				),
			)
			.limit(1);
		return !!scanned;
	},
};

export const joinLinksService = {
	/** The person's personal join token for the event, created on first use. */
	async tokenFor(eventId: string, person: PersonRef): Promise<string> {
		const [existing] = await db
			.select({ token: eventJoinLinks.token })
			.from(eventJoinLinks)
			.where(personWhere(eventJoinLinks, eventId, person))
			.limit(1);
		if (existing) return existing.token;
		const token = randomBytes(24).toString("base64url");
		await db
			.insert(eventJoinLinks)
			.values({
				id: crypto.randomUUID(),
				token,
				eventId,
				userId: person.userId ?? null,
				ticketParticipantId: person.ticketParticipantId ?? null,
				createdAt: new Date().toISOString(),
			})
			.onConflictDoNothing();
		// A concurrent first use may have won the insert: read the stored one.
		const [stored] = await db
			.select({ token: eventJoinLinks.token })
			.from(eventJoinLinks)
			.where(personWhere(eventJoinLinks, eventId, person))
			.limit(1);
		return stored?.token ?? token;
	},

	/** The event and person a token belongs to, or null. */
	async resolve(
		token: string,
	): Promise<{ eventId: string; person: PersonRef } | null> {
		const [row] = await db
			.select({
				eventId: eventJoinLinks.eventId,
				userId: eventJoinLinks.userId,
				ticketParticipantId: eventJoinLinks.ticketParticipantId,
			})
			.from(eventJoinLinks)
			.where(eq(eventJoinLinks.token, token))
			.limit(1);
		if (!row) return null;
		const person: PersonRef | null = row.userId
			? { userId: row.userId }
			: row.ticketParticipantId
				? { ticketParticipantId: row.ticketParticipantId }
				: null;
		return person ? { eventId: row.eventId, person } : null;
	},
};

export const organizersService = {
	/** Is this account an organiser of the event: its creator or an added organiser? */
	async isOrganizer(eventId: string, userId: string): Promise<boolean> {
		const [creator] = await db
			.select({ id: events.id })
			.from(events)
			.where(and(eq(events.id, eventId), eq(events.userId, userId)))
			.limit(1);
		if (creator) return true;
		const [added] = await db
			.select({ userId: eventOrganizers.userId })
			.from(eventOrganizers)
			.where(
				and(
					eq(eventOrganizers.eventId, eventId),
					eq(eventOrganizers.userId, userId),
				),
			)
			.limit(1);
		return !!added;
	},

	/** Ids of everyone who organises the event: its creator and the people added to it. */
	async idsOf(eventId: string): Promise<string[]> {
		const [creator] = await db
			.select({ id: events.userId })
			.from(events)
			.where(eq(events.id, eventId))
			.limit(1);
		const added = await db
			.select({ id: eventOrganizers.userId })
			.from(eventOrganizers)
			.where(eq(eventOrganizers.eventId, eventId));
		return [
			...new Set([...(creator ? [creator.id] : []), ...added.map((a) => a.id)]),
		];
	},

	/** The added organisers of an event (public shapes), oldest first. */
	async list(eventId: string) {
		return db
			.select(publicUserSelect)
			.from(eventOrganizers)
			.innerJoin(users, eq(users.id, eventOrganizers.userId))
			.where(eq(eventOrganizers.eventId, eventId))
			.orderBy(eventOrganizers.createdAt);
	},

	async add(eventId: string, userId: string, addedBy: string): Promise<void> {
		await db
			.insert(eventOrganizers)
			.values({ eventId, userId, addedBy, createdAt: new Date().toISOString() })
			.onConflictDoNothing();
	},

	async remove(eventId: string, userId: string): Promise<void> {
		await db
			.delete(eventOrganizers)
			.where(
				and(
					eq(eventOrganizers.eventId, eventId),
					eq(eventOrganizers.userId, userId),
				),
			);
	},
};
