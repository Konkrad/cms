import { and, eq, isNull } from "drizzle-orm";
import { db, publicUserSelect, publicUserThumbnailUrl } from "~/core";
import { users } from "~/core/schema";
import { placesTaken } from "../capacity";
import { eventOrganizers, type TeamRole } from "../schema/event-organizers";
import { inventoryGroups } from "../schema/inventory-groups";
import { products } from "../schema/products";
import { tickets } from "../schema/tickets";
import { transactions } from "../schema/transactions";
import { productsService } from "./products";
import { ticketsService } from "./tickets";

/** Why a person could not be added with a team ticket. */
export type TeamTicketProblem = "unknownProduct" | "full";

/**
 * Places a ticket type has left: its ticket group's capacity minus what all its types have
 * taken (sold, free and team tickets alike), and the type's own limit if it has one.
 */
function placesLeft(
	product: { maxQuantity: number; soldQuantity: number; heldQuantity: number },
	group: { maxCapacity: number },
	groupTaken: number,
): number {
	const inGroup = group.maxCapacity - groupTaken;
	return product.maxQuantity > 0
		? Math.min(inGroup, product.maxQuantity - placesTaken(product))
		: inGroup;
}

/**
 * An event's team besides its creator: organisers (who run the event) and helpers (volunteers,
 * speakers, crew, without admin access). A team member may get a free team ticket of a ticket
 * type the organiser picks; it uses one of that type's places, like any ticket. Server-only.
 */
export const teamService = {
	/** The team of an event (public shapes with role and team ticket), oldest first. */
	async list(eventId: string) {
		return db
			.select({
				...publicUserSelect,
				role: eventOrganizers.role,
				ticketId: eventOrganizers.ticketId,
			})
			.from(eventOrganizers)
			.innerJoin(users, eq(users.id, eventOrganizers.userId))
			.where(eq(eventOrganizers.eventId, eventId))
			.orderBy(eventOrganizers.createdAt);
	},

	/**
	 * The team as the event page shows it: name, role and public thumbnail (never the team
	 * ticket or the private picture key), oldest first.
	 */
	async publicList(eventId: string) {
		const rows = await db
			.select({
				...publicUserSelect,
				profilePicture: users.profilePicture,
				profilePictureSmall: users.profilePictureSmall,
				role: eventOrganizers.role,
			})
			.from(eventOrganizers)
			.innerJoin(users, eq(users.id, eventOrganizers.userId))
			.where(eq(eventOrganizers.eventId, eventId))
			.orderBy(eventOrganizers.createdAt);
		return rows.map(({ profilePicture, profilePictureSmall, ...user }) => ({
			...user,
			avatarUrl: publicUserThumbnailUrl({
				profilePicture,
				profilePictureSmall,
			}),
		}));
	},

	/**
	 * An event's ticket types with the places each has left and how many of its tickets are
	 * team tickets, for the "Add to team" choice and the Tickets tab.
	 */
	async ticketTypes(eventId: string) {
		const rows = await db
			.select({
				id: products.id,
				name: products.name,
				maxQuantity: products.maxQuantity,
				soldQuantity: products.soldQuantity,
				heldQuantity: products.heldQuantity,
				groupId: inventoryGroups.id,
				maxCapacity: inventoryGroups.maxCapacity,
			})
			.from(products)
			.innerJoin(
				inventoryGroups,
				eq(inventoryGroups.id, products.inventoryGroupId),
			)
			.where(eq(products.eventId, eventId));
		const takenByGroup = new Map<string, number>();
		for (const r of rows)
			takenByGroup.set(
				r.groupId,
				(takenByGroup.get(r.groupId) ?? 0) + placesTaken(r),
			);
		const teamTickets = await db
			.select({ productId: tickets.productId })
			.from(eventOrganizers)
			.innerJoin(tickets, eq(tickets.id, eventOrganizers.ticketId))
			.where(eq(eventOrganizers.eventId, eventId));
		const teamByProduct = new Map<string, number>();
		for (const t of teamTickets)
			teamByProduct.set(t.productId, (teamByProduct.get(t.productId) ?? 0) + 1);
		return rows.map((r) => ({
			id: r.id,
			name: r.name,
			left: Math.max(0, placesLeft(r, r, takenByGroup.get(r.groupId) ?? 0)),
			team: teamByProduct.get(r.id) ?? 0,
		}));
	},

	/**
	 * Puts a person on the team with a role (or changes their role), and gives them a free team
	 * ticket of `productId` when given and they have no ticket for the event yet. Returns a
	 * problem instead when the ticket type is not this event's or has no places left.
	 */
	async add(
		eventId: string,
		userId: string,
		addedBy: string,
		role: TeamRole,
		productId?: string | null,
	): Promise<TeamTicketProblem | null> {
		let ticketId: string | null = null;
		if (productId) {
			const types = await this.ticketTypes(eventId);
			const type = types.find((t) => t.id === productId);
			if (!type) return "unknownProduct";
			const [held] = await db
				.select({ id: tickets.id })
				.from(tickets)
				.where(and(eq(tickets.eventId, eventId), eq(tickets.buyerId, userId)))
				.limit(1);
			// Someone who already holds a ticket keeps it and gets no second one.
			if (!held) {
				if (type.left < 1) return "full";
				const ticket = await ticketsService.createFreeTicket({
					productId,
					eventId,
					buyerId: userId,
				});
				await productsService.incrementSold(productId, 1);
				ticketId = ticket.id;
			}
		}
		await db
			.insert(eventOrganizers)
			.values({
				eventId,
				userId,
				role,
				ticketId,
				addedBy,
				createdAt: new Date().toISOString(),
			})
			.onConflictDoUpdate({
				target: [eventOrganizers.eventId, eventOrganizers.userId],
				set: ticketId ? { role, ticketId } : { role },
			});
		return null;
	},

	/**
	 * Takes a person off the team. Their team ticket goes too, and frees its place, unless it was
	 * already scanned (then they came, and the ticket stays as the record of it).
	 */
	async remove(eventId: string, userId: string): Promise<void> {
		const [member] = await db
			.select({ ticketId: eventOrganizers.ticketId })
			.from(eventOrganizers)
			.where(
				and(
					eq(eventOrganizers.eventId, eventId),
					eq(eventOrganizers.userId, userId),
				),
			)
			.limit(1);
		if (!member) return;
		await db
			.delete(eventOrganizers)
			.where(
				and(
					eq(eventOrganizers.eventId, eventId),
					eq(eventOrganizers.userId, userId),
				),
			);
		if (!member.ticketId) return;
		const [ticket] = await db
			.select({
				id: tickets.id,
				productId: tickets.productId,
				transactionId: tickets.transactionId,
			})
			.from(tickets)
			.where(and(eq(tickets.id, member.ticketId), isNull(tickets.scannedAt)))
			.limit(1);
		if (!ticket) return;
		await db.delete(tickets).where(eq(tickets.id, ticket.id));
		// A team ticket's order is free and holds only that ticket.
		await db
			.delete(transactions)
			.where(
				and(
					eq(transactions.id, ticket.transactionId),
					isNull(transactions.paymentId),
				),
			);
		await productsService.decrementSold(ticket.productId, 1);
	},
};
