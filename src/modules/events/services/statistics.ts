import { and, eq, gte, inArray, isNotNull, isNull, lt } from "drizzle-orm";
import {
	adminUrl,
	type Demographics,
	db,
	getRootScope,
	lastMonths,
	MIN_GROUP_SIZE,
	moduleSettings,
	type PeopleBreakdownResult,
	peopleBreakdowns,
	perMonth,
	type StatBucket,
	statisticsService,
} from "~/core";
import { scopeMemberships, scopes, users } from "~/core/schema";
import { eventAttendance } from "../schema/event-attendance";
import { events } from "../schema/events";
import { participationStatus } from "../schema/participation-status";
import { products } from "../schema/products";
import { ticketParticipants } from "../schema/ticket-participants";
import { tickets } from "../schema/tickets";
import { transactionItems } from "../schema/transaction-items";
import { transactions } from "../schema/transactions";
import { attendanceService } from "./attendance";

/**
 * Event statistics (aggregates only, server-only). "Came" = on a scanned ticket (a scan checks in
 * everyone on it: its participants, or the buyer when it names none), joined through their
 * personal link, or marked by an organiser. Breakdowns of
 * people (age, gender, tier, home chapter) go through core's `statisticsService`, which hides
 * small groups; plain counts (orders, tickets, party sizes) are shown as they are, like the
 * attendance list the organizers already see.
 */

const CHUNK = 500;

/** One person on a scanned ticket: an account, or a companion without one (`userId` null). */
interface CheckedInPerson {
	eventId: string;
	transactionId: string;
	userId: string | null;
}

export interface EventStatistics {
	/** The event has ended: tickets not scanned by now are no-shows. */
	past: boolean;
	rsvp: { yes: number; maybe: number; no: number };
	paidOrders: number;
	ticketsIssued: number;
	ticketsScanned: number;
	/** People on issued tickets (seats), and on scanned ones (came). */
	peopleOnTickets: number;
	peopleCame: number;
	/** Of the people who came: companions without an account. */
	cameWithoutAccount: number;
	/** Orders of the people who came, by how many came on it. */
	party: { alone: number; plusOne: number; group: number };
	/**
	 * People with an account who came, by how engaged they were before this event: first event
	 * ever, new (too little history to rate), came back after being lost, occasional, regular,
	 * core (`engagementOf`).
	 */
	history: {
		firstTime: number;
		new: number;
		cameBack: number;
		occasional: number;
		regular: number;
		core: number;
	};
	engagementRule: EngagementRule;
	whoCame: Demographics;
	homes: StatBucket[];
	/** Who came by what other modules know (e.g. qualifications); people with an account. */
	breakdowns: PeopleBreakdownResult[];
	/** Paid orders per product (tickets sold and revenue in EUR). */
	products: Array<{ name: string; sold: number; revenue: number }>;
	/**
	 * From interest to purchase, people with an account: interested (said yes or maybe, or
	 * started a checkout), started a checkout, bought (has a paid order). Each step is part of
	 * the one before, so the gaps are the lost prospects.
	 */
	funnel: SalesFunnel;
	/** The funnel per day, cumulative (empty when nobody started a checkout). */
	timeline: SalesDay[];
	/**
	 * The funnel per campaign channel (a link's `utm_source`), by the channel of each person's
	 * first step; empty when nobody came by a channel.
	 */
	channels: ChannelFunnel[];
}

/**
 * One channel's funnel. `channel`: the stored name, `null` for direct or unknown, `"*other"`
 * for the channels merged because fewer than `MIN_GROUP_SIZE` people came by each (`groups`
 * of them). Counts are null when the row has fewer than `MIN_GROUP_SIZE` interested people.
 */
export interface ChannelFunnel {
	channel: string | null;
	interested: number | null;
	checkout: number | null;
	bought: number | null;
	groups?: number;
}

/** The merged row of small channels. */
export const OTHER_CHANNELS = "*other";

/**
 * The sales funnel per campaign channel. A person's channel is the one of their first step
 * (their first yes or maybe, or their first order, whichever came first; at the same moment the
 * one with a channel). Channels with fewer than `MIN_GROUP_SIZE` interested people are merged
 * into one "other" row; the direct row (no channel) comes last.
 */
export function funnelByChannel(
	rsvps: ReadonlyArray<{
		userId: string;
		status: string;
		updatedAt: string;
		interestedAt: string | null;
		channel: string | null;
	}>,
	orders: ReadonlyArray<{
		userId: string;
		status: string;
		createdAt: string;
		channel: string | null;
	}>,
	min: number = MIN_GROUP_SIZE,
): ChannelFunnel[] {
	const first = new Map<string, { at: string; channel: string | null }>();
	const step = (userId: string, at: string, channel: string | null) => {
		const prev = first.get(userId);
		if (!prev || at < prev.at || (at === prev.at && !prev.channel && channel))
			first.set(userId, { at, channel });
	};
	for (const r of rsvps)
		if (r.status === "yes" || r.status === "maybe")
			step(r.userId, r.interestedAt ?? r.updatedAt, r.channel);
	for (const o of orders) step(o.userId, o.createdAt, o.channel);
	if (![...first.values()].some((f) => f.channel)) return [];

	const checkout = new Set(orders.map((o) => o.userId));
	const bought = new Set(
		orders.filter((o) => o.status === "paid").map((o) => o.userId),
	);
	const rows = new Map<
		string | null,
		{ interested: number; checkout: number; bought: number }
	>();
	for (const [userId, { channel }] of first) {
		const row = rows.get(channel) ?? { interested: 0, checkout: 0, bought: 0 };
		row.interested++;
		if (checkout.has(userId)) row.checkout++;
		if (bought.has(userId)) row.bought++;
		rows.set(channel, row);
	}
	const named: ChannelFunnel[] = [];
	const other = { interested: 0, checkout: 0, bought: 0, groups: 0 };
	for (const [channel, row] of rows) {
		if (channel === null) continue;
		if (row.interested >= min) named.push({ channel, ...row });
		else {
			other.interested += row.interested;
			other.checkout += row.checkout;
			other.bought += row.bought;
			other.groups++;
		}
	}
	named.sort(
		(a, b) =>
			(b.interested ?? 0) - (a.interested ?? 0) ||
			(a.channel ?? "").localeCompare(b.channel ?? ""),
	);
	const hideSmall = (row: ChannelFunnel): ChannelFunnel =>
		(row.interested ?? 0) < min
			? { ...row, interested: null, checkout: null, bought: null }
			: row;
	const direct = rows.get(null);
	return [
		...named,
		...(other.groups > 0
			? [hideSmall({ channel: OTHER_CHANNELS, ...other })]
			: []),
		...(direct ? [hideSmall({ channel: null, ...direct })] : []),
	];
}

export interface SalesFunnel {
	interested: number;
	checkout: number;
	bought: number;
}

/** One day of the sales timeline (UTC date), totals up to and including that day. */
export interface SalesDay extends SalesFunnel {
	day: string;
}

/** The timeline covers at most this many days, up to its last day. */
const TIMELINE_MAX_DAYS = 366;
const DAY_MS = 86400000;

/**
 * The sales funnel per person and its cumulative timeline. A person counts from their first
 * step: interested from their first yes/maybe (answers from before that date was kept: the day
 * they last changed it) or first checkout,
 * whichever is earlier; checkout from their first order; bought from their first paid one.
 * The timeline runs from the first interest to the event's start (or today, if earlier), and
 * on to the last step after it.
 */
export function salesFunnel(
	rsvps: ReadonlyArray<{
		userId: string;
		status: string;
		updatedAt: string;
		interestedAt: string | null;
	}>,
	orders: ReadonlyArray<{
		userId: string;
		status: string;
		createdAt: string;
		paymentDate: string;
	}>,
	eventStart: string,
	now: Date,
): { funnel: SalesFunnel; timeline: SalesDay[] } {
	const day = (iso: string) => iso.slice(0, 10);
	const earliest = (map: Map<string, string>, id: string, at: string) => {
		const d = day(at);
		const prev = map.get(id);
		if (!prev || d < prev) map.set(id, d);
	};
	const interested = new Map<string, string>();
	const checkout = new Map<string, string>();
	const bought = new Map<string, string>();
	for (const r of rsvps)
		if (r.status === "yes" || r.status === "maybe")
			earliest(interested, r.userId, r.interestedAt ?? r.updatedAt);
	for (const o of orders) {
		earliest(interested, o.userId, o.createdAt);
		earliest(checkout, o.userId, o.createdAt);
		if (o.status === "paid") earliest(bought, o.userId, o.paymentDate);
	}
	const funnel = {
		interested: interested.size,
		checkout: checkout.size,
		bought: bought.size,
	};
	if (checkout.size === 0) return { funnel, timeline: [] };

	const days = [
		...interested.values(),
		...checkout.values(),
		...bought.values(),
	];
	const today = day(now.toISOString());
	const start = day(eventStart);
	let last = days.reduce((a, b) => (b > a ? b : a));
	const until = start < today ? start : today;
	if (until > last) last = until;
	let first = days.reduce((a, b) => (b < a ? b : a));
	const lastMs = Date.parse(`${last}T00:00:00Z`);
	const minFirst = day(
		new Date(lastMs - (TIMELINE_MAX_DAYS - 1) * DAY_MS).toISOString(),
	);
	if (first < minFirst) first = minFirst;

	const perDay = (map: Map<string, string>) => {
		const counts = new Map<string, number>();
		let before = 0;
		for (const d of map.values()) {
			if (d < first) before++;
			else counts.set(d, (counts.get(d) ?? 0) + 1);
		}
		return { counts, before };
	};
	const steps = {
		interested: perDay(interested),
		checkout: perDay(checkout),
		bought: perDay(bought),
	};
	const totals = {
		interested: steps.interested.before,
		checkout: steps.checkout.before,
		bought: steps.bought.before,
	};
	const timeline: SalesDay[] = [];
	for (let ms = Date.parse(`${first}T00:00:00Z`); ms <= lastMs; ms += DAY_MS) {
		const d = new Date(ms).toISOString().slice(0, 10);
		totals.interested += steps.interested.counts.get(d) ?? 0;
		totals.checkout += steps.checkout.counts.get(d) ?? 0;
		totals.bought += steps.bought.counts.get(d) ?? 0;
		timeline.push({ day: d, ...totals });
	}
	return { funnel, timeline };
}

export interface ScopeEventStatistics {
	/** Published events per month by start, the last 12 months. */
	eventsPerMonth: StatBucket[];
	/** People who came per month (by event start), the last 12 months. */
	attendeesPerMonth: StatBucket[];
	/** Tickets of ended events of the last 12 months: issued and scanned. */
	ticketsIssued: number;
	ticketsScanned: number;
	/** The scope's members by how engaged they are now (`engagementOf`). */
	engagement: Record<EngagementLevel, number>;
	engagementRule: EngagementRule;
	/** The scope's members by which events they ever came to: chapter events, global (root) ones, both. */
	eventKinds: {
		chapterOnly: number;
		globalOnly: number;
		both: number;
		never: number;
	};
	/** The scope's members by how they took part: only in person, only online, both. */
	formats: {
		inPersonOnly: number;
		onlineOnly: number;
		both: number;
		never: number;
	};
	/** People with an account by how many of the subtree's events they came to (all time). */
	visits: { once: number; twoToFour: number; fivePlus: number };
	/** Who came to the subtree's events in the last 12 months. */
	whoCame: Demographics;
	homes: StatBucket[];
	breakdowns: PeopleBreakdownResult[];
}

/** One row of the comparison of scopes below (`eventStatisticsService.ranking`). */
export interface ChapterRow {
	id: string;
	name: string;
	/** The scope it belongs to, when not directly below the page's scope (e.g. its region). */
	parentName: string | null;
	/** Its own statistics page. */
	url: string;
	members: number;
	events: number;
	came: number;
	engaged: number;
}

async function inChunks<T>(
	ids: readonly string[],
	query: (chunk: string[]) => Promise<T[]>,
): Promise<T[]> {
	const out: T[] = [];
	for (let i = 0; i < ids.length; i += CHUNK)
		out.push(...(await query(ids.slice(i, i + CHUNK))));
	return out;
}

/**
 * Everyone who came to these events, once per person and event: on a scanned ticket (everyone
 * on it), joined through their personal link, or marked by an organiser. `transactionId` is the
 * order they came on (their ticket's), or their own for people without a ticket.
 */
async function checkedInPeople(
	eventIds: readonly string[],
): Promise<CheckedInPerson[]> {
	const [rows, records] = await Promise.all([
		inChunks(eventIds, (chunk) =>
			db
				.select({
					eventId: tickets.eventId,
					transactionId: tickets.transactionId,
					scannedAt: tickets.scannedAt,
					buyerId: tickets.buyerId,
					participantId: ticketParticipants.id,
					participantUserId: ticketParticipants.userId,
				})
				.from(tickets)
				.leftJoin(
					ticketParticipants,
					eq(ticketParticipants.ticketId, tickets.id),
				)
				.where(inArray(tickets.eventId, chunk)),
		),
		attendanceService.recordsForEvents(eventIds),
	]);
	// Each person on a ticket, by event: their key and the order they are on.
	const onTicket = new Map<
		string,
		{ transactionId: string; userId: string | null }
	>();
	const came = new Map<string, CheckedInPerson>();
	for (const r of rows) {
		const userId = r.participantId ? r.participantUserId : r.buyerId;
		const key = `${r.eventId}|${userId ? `u:${userId}` : `p:${r.participantId}`}`;
		onTicket.set(key, { transactionId: r.transactionId, userId });
		if (r.scannedAt)
			came.set(key, {
				eventId: r.eventId,
				transactionId: r.transactionId,
				userId,
			});
	}
	for (const r of records) {
		const key = `${r.eventId}|${r.userId ? `u:${r.userId}` : `p:${r.ticketParticipantId}`}`;
		if (came.has(key)) continue;
		const ticket = onTicket.get(key);
		came.set(key, {
			eventId: r.eventId,
			// Without a ticket (signed up with a "yes") they came on their own.
			transactionId: ticket?.transactionId ?? `own:${key}`,
			userId: r.userId,
		});
	}
	return [...came.values()];
}

/** People on these tickets (participants, or 1 for a ticket that names none). */
async function seatsOf(ticketIds: readonly string[]): Promise<number> {
	const rows = await inChunks(ticketIds, (chunk) =>
		db
			.select({ ticketId: ticketParticipants.ticketId })
			.from(ticketParticipants)
			.where(inArray(ticketParticipants.ticketId, chunk)),
	);
	const named = new Map<string, number>();
	for (const r of rows) named.set(r.ticketId, (named.get(r.ticketId) ?? 0) + 1);
	return ticketIds.reduce((sum, id) => sum + (named.get(id) ?? 1), 0);
}

/**
 * Every event these people took part in, anywhere: its start, whether it is a global (root)
 * event and whether they took part online. In person = on a scanned ticket, or marked by an
 * organiser at an in-person or hybrid event; online = joined through their personal link, or
 * marked at an online event.
 */
async function attendanceOf(userIds: readonly string[]): Promise<
	Array<{
		userId: string;
		eventId: string;
		startDate: string;
		global: boolean;
		online: boolean;
	}>
> {
	const root = await getRootScope();
	const eventColumns = {
		eventId: events.id,
		startDate: events.startDate,
		scopeId: events.scopeId,
		locationType: events.locationType,
	};
	const asParticipant = await inChunks(userIds, (chunk) =>
		db
			.select({
				userId: ticketParticipants.userId,
				scannedAt: tickets.scannedAt,
				...eventColumns,
			})
			.from(ticketParticipants)
			.innerJoin(tickets, eq(tickets.id, ticketParticipants.ticketId))
			.innerJoin(events, eq(events.id, tickets.eventId))
			.where(inArray(ticketParticipants.userId, chunk)),
	);
	// A ticket that names no participants is the buyer's.
	const asBuyer = await inChunks(userIds, (chunk) =>
		db
			.select({
				userId: tickets.buyerId,
				scannedAt: tickets.scannedAt,
				...eventColumns,
			})
			.from(tickets)
			.innerJoin(events, eq(events.id, tickets.eventId))
			.leftJoin(ticketParticipants, eq(ticketParticipants.ticketId, tickets.id))
			.where(
				and(inArray(tickets.buyerId, chunk), isNull(ticketParticipants.id)),
			),
	);
	// Joined through their personal link (online), or marked by an organiser (online for an
	// online event, else in person).
	const recorded = await inChunks(userIds, (chunk) =>
		db
			.select({
				userId: eventAttendance.userId,
				source: eventAttendance.source,
				...eventColumns,
			})
			.from(eventAttendance)
			.innerJoin(events, eq(events.id, eventAttendance.eventId))
			.where(inArray(eventAttendance.userId, chunk)),
	);
	const atTheDoor = [...asParticipant, ...asBuyer].flatMap((r) =>
		r.userId && r.scannedAt ? [{ ...r, userId: r.userId, online: false }] : [],
	);
	const remote = recorded.flatMap((r) =>
		r.userId
			? [
					{
						...r,
						userId: r.userId,
						online: r.source === "join" || r.locationType === "online",
					},
				]
			: [],
	);
	return [...atTheDoor, ...remote].map((r) => ({
		userId: r.userId,
		eventId: r.eventId,
		startDate: r.startDate,
		global: r.scopeId === root?.id,
		online: r.online,
	}));
}

/**
 * How engaged a person is: of the last `engagementWindow` events they could have attended
 * before a date (the events of their chapters and the chapters above, global events, and any
 * event they did attend; only since they joined), the share they took part in. Core and
 * regular from the settings' thresholds, occasional below; lost = took part before, but in none
 * of those; new = took part, but had fewer than `minEvents` events to attend so far (too early
 * to rate); never = never took part. Adapts to how often a chapter holds events.
 */
export type EngagementLevel =
	| "core"
	| "regular"
	| "occasional"
	| "lost"
	| "new"
	| "never";

export interface EngagementRule {
	window: number;
	corePercent: number;
	regularPercent: number;
	minEvents: number;
}

export function engagementRule(): EngagementRule {
	const s = moduleSettings("events");
	return {
		window: s.engagementWindow,
		corePercent: s.corePercent,
		regularPercent: s.regularPercent,
		minEvents: s.engagementMinEvents,
	};
}

/** Engagement levels of these people before `before` (ISO date), leaving out `skipEventId`. */
async function engagementOf(
	userIds: readonly string[],
	before: string,
	rule: EngagementRule,
	skipEventId?: string,
): Promise<Map<string, EngagementLevel>> {
	const unique = [...new Set(userIds)];
	const [attendance, memberships, scopeRows, joined, published] =
		await Promise.all([
			attendanceOf(unique),
			inChunks(unique, (chunk) =>
				db
					.select({
						userId: scopeMemberships.userId,
						scopeId: scopeMemberships.scopeId,
					})
					.from(scopeMemberships)
					.where(inArray(scopeMemberships.userId, chunk)),
			),
			db.select({ id: scopes.id, parentId: scopes.parentId }).from(scopes),
			inChunks(unique, (chunk) =>
				db
					.select({ id: users.id, createdAt: users.createdAt })
					.from(users)
					.where(inArray(users.id, chunk)),
			),
			db
				.select({
					id: events.id,
					scopeId: events.scopeId,
					startDate: events.startDate,
				})
				.from(events)
				.where(
					and(eq(events.status, "published"), lt(events.startDate, before)),
				),
		]);
	const parentOf = new Map(scopeRows.map((r) => [r.id, r.parentId]));
	const root = scopeRows.find((r) => r.parentId === null)?.id;
	const joinedAt = new Map(joined.map((r) => [r.id, r.createdAt]));
	const candidates = published
		.filter((e) => e.id !== skipEventId)
		.sort((a, b) => (a.startDate < b.startDate ? 1 : -1));

	const reachable = new Map<string, Set<string>>();
	for (const m of memberships) {
		const set = reachable.get(m.userId) ?? new Set(root ? [root] : []);
		for (
			let id: string | null | undefined = m.scopeId;
			id;
			id = parentOf.get(id)
		)
			set.add(id);
		reachable.set(m.userId, set);
	}
	const attended = new Map<string, Set<string>>();
	for (const a of attendance)
		if (a.startDate < before && a.eventId !== skipEventId)
			attended.set(
				a.userId,
				(attended.get(a.userId) ?? new Set()).add(a.eventId),
			);

	const levels = new Map<string, EngagementLevel>();
	for (const id of unique) {
		const went = attended.get(id);
		if (!went?.size) {
			levels.set(id, "never");
			continue;
		}
		const could = reachable.get(id) ?? new Set(root ? [root] : []);
		const since = joinedAt.get(id) ?? "";
		const window = candidates
			.filter(
				(e) => went.has(e.id) || (could.has(e.scopeId) && e.startDate >= since),
			)
			.slice(0, rule.window);
		if (window.length < rule.minEvents) {
			levels.set(id, "new");
			continue;
		}
		const share =
			(window.filter((e) => went.has(e.id)).length / window.length) * 100;
		levels.set(
			id,
			share === 0
				? "lost"
				: share >= rule.corePercent
					? "core"
					: share >= rule.regularPercent
						? "regular"
						: "occasional",
		);
	}
	return levels;
}

function distinctUsers(people: CheckedInPerson[]): string[] {
	return [...new Set(people.flatMap((p) => (p.userId ? [p.userId] : [])))];
}

export const eventStatisticsService = {
	/** The statistics tab of one event, its home chapter = the event's scope. */
	async forEvent(
		event: { id: string; scopeId: string; startDate: string; endDate: string },
		now: Date = new Date(),
	): Promise<EventStatistics> {
		const [rsvpRows, eventTickets, paid, came, sales, orders] =
			await Promise.all([
				db
					.select({
						userId: participationStatus.userId,
						status: participationStatus.status,
						updatedAt: participationStatus.updatedAt,
						interestedAt: participationStatus.interestedAt,
						channel: participationStatus.channel,
					})
					.from(participationStatus)
					.where(eq(participationStatus.eventId, event.id)),
				db
					.select({ id: tickets.id, scannedAt: tickets.scannedAt })
					.from(tickets)
					.where(eq(tickets.eventId, event.id)),
				db
					.select({ id: transactions.id })
					.from(transactions)
					.where(
						and(
							eq(transactions.eventId, event.id),
							eq(transactions.status, "paid"),
						),
					),
				checkedInPeople([event.id]),
				db
					.select({
						name: products.name,
						quantity: transactionItems.quantity,
						unitPrice: transactionItems.unitPrice,
					})
					.from(transactionItems)
					.innerJoin(
						transactions,
						eq(transactions.id, transactionItems.transactionId),
					)
					.innerJoin(products, eq(products.id, transactionItems.productId))
					.where(
						and(
							eq(transactions.eventId, event.id),
							eq(transactions.status, "paid"),
						),
					),
				db
					.select({
						userId: transactions.userId,
						status: transactions.status,
						createdAt: transactions.createdAt,
						paymentDate: transactions.paymentDate,
						channel: transactions.channel,
					})
					.from(transactions)
					.where(eq(transactions.eventId, event.id)),
			]);

		const rsvp = { yes: 0, maybe: 0, no: 0 };
		for (const r of rsvpRows) rsvp[r.status]++;

		const perOrder = new Map<string, number>();
		for (const p of came)
			perOrder.set(p.transactionId, (perOrder.get(p.transactionId) ?? 0) + 1);
		const party = { alone: 0, plusOne: 0, group: 0 };
		for (const n of perOrder.values()) {
			if (n === 1) party.alone++;
			else if (n === 2) party.plusOne++;
			else party.group++;
		}

		const userIds = distinctUsers(came);
		// How engaged each person was before this event.
		const rule = engagementRule();
		const levels = await engagementOf(userIds, event.startDate, rule, event.id);
		const history = {
			firstTime: 0,
			new: 0,
			cameBack: 0,
			occasional: 0,
			regular: 0,
			core: 0,
		};
		for (const level of levels.values()) {
			if (level === "never") history.firstTime++;
			else if (level === "lost") history.cameBack++;
			else history[level]++;
		}

		const byProduct = new Map<string, { sold: number; revenue: number }>();
		for (const s of sales) {
			const row = byProduct.get(s.name) ?? { sold: 0, revenue: 0 };
			row.sold += s.quantity;
			row.revenue += s.quantity * s.unitPrice;
			byProduct.set(s.name, row);
		}

		const [whoCame, homes, peopleOnTickets, breakdowns] = await Promise.all([
			statisticsService.demographicsOf(userIds),
			statisticsService.homesOf(userIds, event.scopeId),
			seatsOf(eventTickets.map((t) => t.id)),
			peopleBreakdowns(userIds),
		]);

		return {
			past: event.endDate < now.toISOString(),
			rsvp,
			...salesFunnel(rsvpRows, orders, event.startDate, now),
			channels: funnelByChannel(rsvpRows, orders),
			paidOrders: paid.length,
			ticketsIssued: eventTickets.length,
			ticketsScanned: eventTickets.filter((t) => t.scannedAt).length,
			peopleOnTickets,
			peopleCame: came.length,
			cameWithoutAccount: came.filter((p) => !p.userId).length,
			party,
			history,
			engagementRule: rule,
			whoCame,
			homes,
			breakdowns,
			products: [...byProduct].map(([name, v]) => ({ name, ...v })),
		};
	},

	/** The events section of a scope's statistics page: the events of the scope and below. */
	async forScopes(
		scopeIds: readonly string[],
		homeScopeId: string,
		memberIds: readonly string[],
		now: Date = new Date(),
	): Promise<ScopeEventStatistics> {
		const months = lastMonths(now);
		const yearAgo = `${months[0]}-01`;
		const nowIso = now.toISOString();
		const scopeEvents = await inChunks(scopeIds, (chunk) =>
			db
				.select({
					id: events.id,
					scopeId: events.scopeId,
					startDate: events.startDate,
					endDate: events.endDate,
				})
				.from(events)
				.where(
					and(inArray(events.scopeId, chunk), eq(events.status, "published")),
				),
		);
		const startOf = new Map(scopeEvents.map((e) => [e.id, e.startDate]));
		const recent = scopeEvents.filter((e) => e.startDate >= yearAgo);
		const ended = recent.filter((e) => e.endDate < nowIso);

		const rule = engagementRule();
		const [came, endedTickets, memberAttendance, levels] = await Promise.all([
			checkedInPeople(scopeEvents.map((e) => e.id)),
			inChunks(
				ended.map((e) => e.id),
				(chunk) =>
					db
						.select({ scannedAt: tickets.scannedAt })
						.from(tickets)
						.where(inArray(tickets.eventId, chunk)),
			),
			attendanceOf(memberIds),
			engagementOf(memberIds, nowIso, rule),
		]);
		const engagement: Record<EngagementLevel, number> = {
			core: 0,
			regular: 0,
			occasional: 0,
			lost: 0,
			new: 0,
			never: 0,
		};
		for (const level of levels.values()) engagement[level]++;

		// Per member: which kinds of events they took part in, and how.
		const kinds = new Map<
			string,
			{ chapter: boolean; global: boolean; online: boolean; inPerson: boolean }
		>();
		for (const a of memberAttendance) {
			if (a.startDate > nowIso) continue;
			const k = kinds.get(a.userId) ?? {
				chapter: false,
				global: false,
				online: false,
				inPerson: false,
			};
			if (a.global) k.global = true;
			else k.chapter = true;
			if (a.online) k.online = true;
			else k.inPerson = true;
			kinds.set(a.userId, k);
		}
		const eventKinds = { chapterOnly: 0, globalOnly: 0, both: 0, never: 0 };
		const formats = { inPersonOnly: 0, onlineOnly: 0, both: 0, never: 0 };
		for (const id of new Set(memberIds)) {
			const k = kinds.get(id);
			if (!k) eventKinds.never++;
			else if (k.chapter && k.global) eventKinds.both++;
			else if (k.global) eventKinds.globalOnly++;
			else eventKinds.chapterOnly++;
			if (!k) formats.never++;
			else if (k.inPerson && k.online) formats.both++;
			else if (k.online) formats.onlineOnly++;
			else formats.inPersonOnly++;
		}

		const cameRecently = came.filter(
			(p) => (startOf.get(p.eventId) ?? "") >= yearAgo,
		);
		const eventsPerUser = new Map<string, Set<string>>();
		for (const p of came)
			if (p.userId)
				eventsPerUser.set(
					p.userId,
					(eventsPerUser.get(p.userId) ?? new Set()).add(p.eventId),
				);
		const visits = { once: 0, twoToFour: 0, fivePlus: 0 };
		for (const set of eventsPerUser.values()) {
			if (set.size === 1) visits.once++;
			else if (set.size < 5) visits.twoToFour++;
			else visits.fivePlus++;
		}

		const recentUsers = distinctUsers(cameRecently);
		const [whoCame, homes, breakdowns] = await Promise.all([
			statisticsService.demographicsOf(recentUsers),
			statisticsService.homesOf(recentUsers, homeScopeId),
			peopleBreakdowns(recentUsers),
		]);

		return {
			eventsPerMonth: perMonth(
				recent.map((e) => e.startDate),
				months,
			),
			attendeesPerMonth: perMonth(
				cameRecently.map((p) => startOf.get(p.eventId)),
				months,
			),
			ticketsIssued: endedTickets.length,
			ticketsScanned: endedTickets.filter((t) => t.scannedAt).length,
			engagement,
			engagementRule: rule,
			eventKinds,
			formats,
			visits,
			whoCame,
			homes,
			breakdowns,
		};
	},

	/**
	 * Compare the scopes below `homeScopeId`: the lowest ones at any depth ("leaves", e.g. every
	 * chapter) or those directly below ("children"), each with the scopes below it. Last 12
	 * months: events and people who came; members, and how many are core or regular. Most
	 * people who came first.
	 */
	async ranking(
		homeScopeId: string,
		mode: "leaves" | "children",
		now: Date = new Date(),
	): Promise<ChapterRow[]> {
		const all = await db.select().from(scopes);
		const childrenOf = new Map<string, typeof all>();
		for (const row of all)
			if (row.parentId)
				childrenOf.set(row.parentId, [
					...(childrenOf.get(row.parentId) ?? []),
					row,
				]);
		const below = (id: string): typeof all =>
			(childrenOf.get(id) ?? []).flatMap((c) => [c, ...below(c.id)]);
		const rows =
			mode === "children"
				? (childrenOf.get(homeScopeId) ?? [])
				: below(homeScopeId).filter((r) => !childrenOf.has(r.id));
		if (rows.length === 0) return [];
		const nameOf = new Map(all.map((r) => [r.id, r.name]));
		const subtreeOf = new Map(
			rows.map((r) => [r.id, new Set([r.id, ...below(r.id).map((c) => c.id)])]),
		);
		const scopeIds = [
			...new Set(rows.flatMap((r) => [...(subtreeOf.get(r.id) ?? [])])),
		];

		const months = lastMonths(now);
		const yearAgo = `${months[0]}-01`;
		const nowIso = now.toISOString();
		const recent = await inChunks(scopeIds, (chunk) =>
			db
				.select({ id: events.id, scopeId: events.scopeId })
				.from(events)
				.where(
					and(
						inArray(events.scopeId, chunk),
						eq(events.status, "published"),
						gte(events.startDate, yearAgo),
						lt(events.startDate, nowIso),
					),
				),
		);
		const scopeOf = new Map(recent.map((e) => [e.id, e.scopeId]));
		const [came, membersPerRow] = await Promise.all([
			checkedInPeople(recent.map((e) => e.id)),
			Promise.all(rows.map((r) => statisticsService.memberIds(r))),
		]);
		const levels = await engagementOf(
			membersPerRow.flat(),
			nowIso,
			engagementRule(),
		);

		return rows
			.map((row, i) => {
				const inRow = subtreeOf.get(row.id) ?? new Set<string>();
				const members = membersPerRow[i];
				return {
					id: row.id,
					name: row.name,
					parentName:
						row.parentId && row.parentId !== homeScopeId
							? (nameOf.get(row.parentId) ?? null)
							: null,
					url: `${adminUrl(row.path)}/statistics`,
					members: members.length,
					events: recent.filter((e) => inRow.has(e.scopeId)).length,
					came: came.filter((p) => inRow.has(scopeOf.get(p.eventId) ?? ""))
						.length,
					engaged: members.filter((id) => {
						const level = levels.get(id);
						return level === "core" || level === "regular";
					}).length,
				};
			})
			.sort((a, b) => b.came - a.came || b.members - a.members);
	},
};
