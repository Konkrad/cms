import { routeAction$, z, zod$ } from "@qwik.dev/router";
import { notify, usersService } from "~/core";
import { t } from "~/core/ui";
import { TEAM_ROLES } from "../schema/event-organizers";
import { teamInvitesService, teamService } from "../services/team";
import { requireAdminEvent } from "./event-guards";

/** Only the event's creator and the scope's managers change its team. */
async function requireTeamEditor(
	event: Parameters<typeof requireAdminEvent>[0],
) {
	const ctx = await requireAdminEvent(event);
	if (ctx.itemManagerOnly && ctx.user.id !== ctx.event.userId)
		throw event.error(403, "Forbidden");
	return ctx;
}

/**
 * Puts a member on the event's team with a role, or changes their role; with a ticket type, also
 * gives them a free team ticket of it (one of its places).
 */
export const useAddToTeam = routeAction$(
	async (data, event) => {
		const { user, event: target } = await requireTeamEditor(event);
		// An existing account only (picked from the search), never the creator.
		const found = await usersService.getPublicProfile(data.userId);
		if (!found || found.id === target.userId)
			return event.fail(400, {
				message: t("events.admin.organizers.unknownUser"),
			});
		const problem = await teamService.add(
			target.id,
			found.id,
			user.id,
			data.role,
			data.productId || null,
		);
		if (problem)
			return event.fail(400, {
				message:
					problem === "full"
						? t("events.admin.people.ticketTypeFull")
						: t("events.admin.people.unknownTicketType"),
			});
		return { success: true };
	},
	zod$({
		userId: z.string().min(1).max(100),
		role: z.enum(TEAM_ROLES),
		productId: z.string().max(100).optional(),
	}),
);

/** Takes someone off the team; an unused team ticket goes with them. */
export const useRemoveFromTeam = routeAction$(
	async (data, event) => {
		const { event: target } = await requireTeamEditor(event);
		await teamService.remove(target.id, data.userId);
		return { success: true };
	},
	zod$({ userId: z.string().min(1).max(100) }),
);

/**
 * Invites someone without an account to the team by email, in a role and with an optional
 * team ticket; the account is created only when they accept. Inviting the same address again
 * sends a new link (the old one stops working).
 */
export const useInviteToTeam = routeAction$(
	async (data, event) => {
		const { user, event: target } = await requireTeamEditor(event);
		const result = await teamInvitesService.invite({
			eventId: target.id,
			email: data.email,
			role: data.role,
			productId: data.productId || null,
			invitedBy: user.id,
		});
		if ("problem" in result)
			return event.fail(400, {
				message:
					result.problem === "full"
						? t("events.admin.people.ticketTypeFull")
						: t("events.admin.people.unknownTicketType"),
			});
		await notify("events.team-invite", {
			to: { emailWithoutAccount: data.email },
			data: {
				eventId: target.id,
				token: result.token,
				role: data.role,
				inviterName: `${user.name} ${user.familyName}`.trim(),
			},
		});
		return { success: true };
	},
	zod$({
		email: z
			.string()
			.trim()
			.toLowerCase()
			.email(t("events.admin.people.invalidEmail"))
			.max(254),
		role: z.enum(TEAM_ROLES),
		productId: z.string().max(100).optional(),
	}),
);

/** Withdraws an open invitation: its link stops working. */
export const useWithdrawTeamInvite = routeAction$(
	async (data, event) => {
		const { event: target } = await requireTeamEditor(event);
		await teamInvitesService.withdraw(target.id, data.inviteId);
		return { success: true };
	},
	zod$({ inviteId: z.string().min(1).max(100) }),
);
