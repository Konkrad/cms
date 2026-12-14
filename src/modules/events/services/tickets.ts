import crypto from "crypto";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import {
	db,
	type PublicUser,
	publicUserColumns,
	t,
	usersService,
} from "~/core";
import type { events } from "../schema/events";
import type { products } from "../schema/products";
import type { ticketParticipants } from "../schema/ticket-participants";
import {
	type InsertTicket,
	insertTicketSchema,
	type Ticket,
	tickets,
	updateTicketSchema,
} from "../schema/tickets";
import { transactions } from "../schema/transactions";
import { attendanceService } from "./attendance";

/** Event fields shown with a viewer's own tickets and purchases. */
export const ownTicketEventColumns = {
	id: true,
	title: true,
	startDate: true,
	endDate: true,
	city: true,
	country: true,
} as const;

/** Relations of a ticket on its holder's tickets page (participants without emails). */
export const ownTicketRelations = {
	event: { columns: ownTicketEventColumns },
	product: true,
	participants: {
		columns: { email: false },
		orderBy: { participantOrder: "asc" },
	},
} as const;

export type OwnTicketParticipant = Omit<
	typeof ticketParticipants.$inferSelect,
	"email"
>;

/** A ticket as its holder sees it (the QR code uuid is theirs to show). */
export type OwnTicket = Ticket & {
	event: Pick<
		typeof events.$inferSelect,
		"id" | "title" | "startDate" | "endDate" | "city" | "country"
	>;
	product: typeof products.$inferSelect;
	participants: OwnTicketParticipant[];
};

/** A ticket buyer's public identity plus their login email (admin-only shapes). */
export type BuyerWithEmail = PublicUser & { email: string | null };

/** Attaches each buyer's login email (resolved server-side from the buyer id). */
async function withBuyerEmails<T extends { buyer: PublicUser }>(
	rows: T[],
): Promise<Array<Omit<T, "buyer"> & { buyer: BuyerWithEmail }>> {
	const emails = await usersService.getEmailsByIds([
		...new Set(rows.map((r) => r.buyer.id)),
	]);
	return rows.map((r) => ({
		...r,
		buyer: { ...r.buyer, email: emails.get(r.buyer.id) ?? null },
	}));
}

export const ticketsService = {
	async create(data: InsertTicket): Promise<Ticket> {
		const validated = insertTicketSchema.parse(data);
		const [ticket] = await db
			.insert(tickets)
			.values(validated as any)
			.returning();
		return ticket;
	},

	async createBulk(
		ticketData: Array<Omit<InsertTicket, "id" | "qrCodeUuid" | "createdAt">>,
	): Promise<Ticket[]> {
		const validated = ticketData.map((data) => insertTicketSchema.parse(data));
		const result = await db
			.insert(tickets)
			.values(validated as any)
			.returning();
		return result;
	},

	/** The tickets issued for an order. */
	async getByTransactionId(transactionId: string): Promise<Ticket[]> {
		return db
			.select()
			.from(tickets)
			.where(eq(tickets.transactionId, transactionId));
	},

	/** Cancels an order's tickets that were not used yet (a refund); returns how many. */
	async deleteUnscannedByTransactionId(transactionId: string): Promise<number> {
		const deleted = await db
			.delete(tickets)
			.where(
				and(
					eq(tickets.transactionId, transactionId),
					isNull(tickets.scannedAt),
				),
			)
			.returning({ id: tickets.id });
		return deleted.length;
	},

	/**
	 * Ticket ids with their QR code uuid, in the order given. Private (the uuid admits whoever
	 * presents it): only for the buyer's own confirmation email.
	 */
	async getQrCodeRefsByIds(
		ids: string[],
	): Promise<Array<{ id: string; qrCodeUuid: string }>> {
		if (ids.length === 0) return [];
		const rows = await db
			.select({ id: tickets.id, qrCodeUuid: tickets.qrCodeUuid })
			.from(tickets)
			.where(inArray(tickets.id, ids));
		const byId = new Map(rows.map((r) => [r.id, r]));
		return ids.flatMap((id) => byId.get(id) ?? []);
	},

	async getById(id: string): Promise<
		| (Ticket & {
				buyer: PublicUser;
				product: typeof products.$inferSelect;
				event: typeof events.$inferSelect;
				participants: Array<typeof ticketParticipants.$inferSelect>;
		  })
		| undefined
	> {
		const result = await db.query.tickets.findFirst({
			where: { id },
			with: {
				buyer: { columns: publicUserColumns },
				product: true,
				event: true,
				participants: {
					orderBy: { participantOrder: "asc" },
				},
			},
		});
		return result as any;
	},

	async rotateQrCode(ticketId: string): Promise<Ticket | undefined> {
		const [result] = await db
			.update(tickets)
			.set({ qrCodeUuid: crypto.randomUUID() })
			.where(eq(tickets.id, ticketId))
			.returning();
		return result;
	},

	async getByQrCodeUuid(qrCodeUuid: string): Promise<
		| (Ticket & {
				buyer: PublicUser;
				product: typeof products.$inferSelect;
				event: typeof events.$inferSelect;
		  })
		| undefined
	> {
		const result = await db.query.tickets.findFirst({
			where: { qrCodeUuid },
			with: {
				buyer: { columns: publicUserColumns },
				product: true,
				event: true,
			},
		});
		return result as any;
	},

	/**
	 * PRIVATE: an event's tickets with the buyer's login email, for the admin tickets
	 * page only (admins search tickets by buyer email).
	 */
	async getByEventIdWithBuyerEmail(eventId: string): Promise<
		Array<
			Ticket & {
				buyer: BuyerWithEmail;
				product: typeof products.$inferSelect;
			}
		>
	> {
		const results = await db.query.tickets.findMany({
			where: { eventId },
			with: {
				buyer: { columns: publicUserColumns },
				product: true,
			},
		});
		return withBuyerEmails(results as any) as any;
	},

	/**
	 * The buyer's own tickets for their tickets page: event summary, product and
	 * participants WITHOUT emails (a participant picked from the member directory got
	 * their email resolved server-side; the buyer must not see it).
	 */
	async getByBuyerId(buyerId: string): Promise<OwnTicket[]> {
		const results = await db.query.tickets.findMany({
			where: { buyerId },
			with: ownTicketRelations,
		});
		return results as OwnTicket[];
	},

	async scanTicket(
		qrDataString: string,
		eventId: string,
	): Promise<
		| {
				success: true;
				ticket: Ticket;
				participants: Array<typeof ticketParticipants.$inferSelect>;
		  }
		| { success: false; error: string }
	> {
		// Look up ticket by the scanned QR UUID
		const currentTicket = await db.query.tickets.findFirst({
			where: { qrCodeUuid: qrDataString },
			with: {
				participants: {
					orderBy: { participantOrder: "asc" },
				},
			},
		});

		if (!currentTicket) {
			return { success: false, error: t("events.service.invalidQrCode") };
		}

		// Verify event ID matches
		if (currentTicket.eventId !== eventId) {
			return { success: false, error: t("events.service.qrCodeIsForA") };
		}

		// Check if already scanned
		if (currentTicket.scannedAt) {
			return {
				success: false,
				error: `Ticket already scanned at ${currentTicket.scannedAt}`,
			};
		}

		// Update ticket as scanned
		const [ticket] = await db
			.update(tickets)
			.set({ scannedAt: new Date().toISOString() })
			.where(and(eq(tickets.id, currentTicket.id), isNull(tickets.scannedAt)))
			.returning();

		if (!ticket) {
			return { success: false, error: t("events.service.failedToScanTicket") };
		}

		return {
			success: true,
			ticket,
			participants: currentTicket.participants as any,
		};
	},

	/** Whether a user holds a ticket for an event, and whether they took part. */
	async getViewerTicketState(
		eventId: string,
		userId: string,
	): Promise<{ hasTicket: boolean; hasAttended: boolean }> {
		const [ticket, attended] = await Promise.all([
			db.query.tickets.findFirst({ where: { eventId, buyerId: userId } }),
			// Took part: scanned (as buyer or companion), joined online, or marked by an organiser.
			attendanceService.hasAttended(eventId, userId),
		]);
		return { hasTicket: !!ticket, hasAttended: attended };
	},

	async getAttendanceStats(eventId: string): Promise<{
		totalTickets: number;
		scannedTickets: number;
		freeTickets: number;
		paidTickets: number;
		attendanceRate: number;
	}> {
		const allTickets = await db.query.tickets.findMany({
			where: { eventId },
			with: {
				product: true,
			},
		});

		const totalTickets = allTickets.length;
		const scannedTickets = allTickets.filter((t) => t.scannedAt).length;
		const freeTickets = allTickets.filter((t) => t.product.price === 0).length;
		const paidTickets = totalTickets - freeTickets;
		const attendanceRate =
			totalTickets > 0 ? (scannedTickets / totalTickets) * 100 : 0;

		return {
			totalTickets,
			scannedTickets,
			freeTickets,
			paidTickets,
			attendanceRate,
		};
	},

	/** PRIVATE: scanned tickets with the buyer's login email, for the admin attendance page only. */
	async getAttendedTicketsWithBuyerEmail(eventId: string): Promise<
		Array<
			Ticket & {
				buyer: BuyerWithEmail;
				product: typeof products.$inferSelect;
				participants: Array<typeof ticketParticipants.$inferSelect>;
			}
		>
	> {
		const results = await db.query.tickets.findMany({
			where: {
				eventId,
				scannedAt: { isNotNull: true },
			},
			with: {
				buyer: { columns: publicUserColumns },
				product: true,
				participants: {
					orderBy: { participantOrder: "asc" },
				},
			},
		});
		return withBuyerEmails(results as any) as any;
	},

	async createFreeTicket(data: {
		productId: string;
		eventId: string;
		buyerId: string;
		/** The campaign channel the buyer came by, if any (#145). */
		channel?: string | null;
	}): Promise<Ticket> {
		// A free order: paid at once, without a payment.
		const { transactionsService } = await import("./transactions");
		const transaction = await transactionsService.create({
			userId: data.buyerId,
			eventId: data.eventId,
			totalAmount: 0,
			transactionFee: 0,
			channel: data.channel ?? null,
		});

		// Create the ticket
		const ticket = await this.create({
			transactionId: transaction.id,
			productId: data.productId,
			eventId: data.eventId,
			buyerId: data.buyerId,
		});

		return ticket;
	},

	/** The visitor's ticket for a product of an event (e.g. right after a free RSVP). */
	async findByBuyer(data: {
		productId: string;
		eventId: string;
		buyerId: string;
	}): Promise<Ticket | undefined> {
		return db.query.tickets.findFirst({
			where: {
				productId: data.productId,
				eventId: data.eventId,
				buyerId: data.buyerId,
			},
		});
	},
};
