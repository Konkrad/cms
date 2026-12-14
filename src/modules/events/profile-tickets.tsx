import { component$, useStore } from "@qwik.dev/core";
import { routeAction$, z, zod$ } from "@qwik.dev/router";
import {
	moduleSettings,
	PaymentActionError,
	requireModuleAuth,
	usersService,
} from "~/core";
import { t } from "~/core/ui";
import PurchaseList from "~theme/routes/profile/PurchaseList";
import QrTicketWall from "~theme/routes/profile/QrTicketWall";
import type { UserDashboardData } from "./profile-tickets-data";
import { orderRefundsService } from "./services/order-refunds";
import { participantsService } from "./services/participants";
import { ticketsService } from "./services/tickets";
import { transactionsService } from "./services/transactions";

/**
 * The buyer cancels their own paid order and gets everything left refunded (#74; minus the
 * processing fee with `selfRefundKeepFee`): only within the self-refund window (hours after
 * buying, before the event starts, no ticket scanned).
 */
export const useRefundOwnOrder = routeAction$(
	async (input, event) => {
		const userData = await requireModuleAuth(event, "events");
		const order = await transactionsService.getById(input.transactionId);
		if (!order || order.userId !== userData.id)
			return event.fail(404, {
				message: t("events.refunds.orderNotFound"),
			});
		if (!(await orderRefundsService.selfRefundUntil(order)))
			return event.fail(400, {
				message: t("events.refunds.windowClosed"),
			});
		try {
			await orderRefundsService.refund(order, null, userData.id, {
				keepFee: moduleSettings("events").selfRefundKeepFee,
			});
		} catch (error) {
			if (error instanceof PaymentActionError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		return { success: true };
	},
	zod$({ transactionId: z.string().uuid() }),
);

const slotsSchema = z.array(
	z.object({
		name: z.string(),
		email: z.string(),
		/** Keep this existing participant of the ticket (its email never left the server). */
		participantId: z.string().nullish(),
		/** A member picked from the directory; their email is resolved server-side. */
		existingUserId: z.string().nullish(),
	}),
);

export const useUpdateParticipants = routeAction$(
	async (input, event) => {
		const userData = await requireModuleAuth(event, "events");

		// Verify the user owns this ticket
		const ticket = await ticketsService.getById(input.ticketId);
		if (!ticket || ticket.buyerId !== userData.id) {
			return {
				failed: true,
				message: t("events.profileTickets.ticketNotFound"),
			};
		}

		let parsed: unknown;
		try {
			parsed = JSON.parse(input.slots);
		} catch {
			return {
				failed: true,
				message: t("events.profileTickets.invalidParticipants"),
			};
		}
		const result = slotsSchema.safeParse(parsed);
		if (!result.success) {
			return {
				failed: true,
				message: t("events.profileTickets.invalidParticipants"),
			};
		}
		// Emails are not round-tripped through the page: resolve them here from the
		// ticket's existing participants or from the picked member's id.
		const existing = new Map(ticket.participants.map((p) => [p.id, p]));
		const pickedEmails = await usersService.getEmailsByIds(
			result.data.flatMap((s) =>
				!s.email.trim() && s.existingUserId ? [s.existingUserId] : [],
			),
		);
		const slots = result.data.map((s) => {
			if (s.email.trim()) return { name: s.name, email: s.email };
			const kept = s.participantId ? existing.get(s.participantId) : undefined;
			const email =
				kept?.email ??
				(s.existingUserId ? pickedEmails.get(s.existingUserId) : undefined) ??
				"";
			return { name: s.name, email };
		});

		await participantsService.replaceForTicket(input.ticketId, slots);
		// Rotate the QR code UUID so the old QR image is invalidated
		const updated = await ticketsService.rotateQrCode(input.ticketId);
		return { success: true, newQrCodeUuid: updated?.qrCodeUuid ?? null };
	},
	zod$({
		ticketId: z.string(),
		/** JSON-encoded array of { name, email } */
		slots: z.string(),
	}),
);

type Props = { dashboard: UserDashboardData };

export const ProfileTickets = component$<Props>(({ dashboard }) => {
	const updateParticipants = useUpdateParticipants();
	const refundOwnOrder = useRefundOwnOrder();
	const qrBust = useStore<Record<string, string>>({});

	return (
		// Inside the personal pages' frame (heading and tabs come from the route).
		<div class="max-w-3xl">
			<p class="mb-8 text-gray-600">
				{t("events.profileTickets.viewYourTicketsAndManage")}
			</p>

			<div class="space-y-8">
				<QrTicketWall
					tickets={dashboard.myQrTickets}
					buyerUserId={dashboard.buyerUserId}
					qrBust={qrBust}
				/>
				<PurchaseList
					transactions={dashboard.transactions}
					buyerUserId={dashboard.buyerUserId}
					updateParticipantsAction={updateParticipants}
					refundOrderAction={refundOwnOrder}
					qrBust={qrBust}
				/>
			</div>
		</div>
	);
});
