import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, z, zod$ } from "@qwik.dev/router";
import { usersService } from "~/core";
import { Button, Card, t } from "~/core/ui";
import { organizersService } from "../services/attendance";
import { eventsService } from "../services/events";
import { requireAdminEvent } from "./event-guards";
import type { AdminOrganizersData } from "./organizers-data";

/** Only the event's creator and the scope's managers change who organises it. */
async function requireOrganizerEditor(
	event: Parameters<typeof requireAdminEvent>[0],
) {
	const ctx = await requireAdminEvent(event);
	if (ctx.itemManagerOnly && ctx.user.id !== ctx.event.userId)
		throw event.error(403, "Forbidden");
	return ctx;
}

export const useAddOrganizer = routeAction$(
	async (data, event) => {
		const { user, event: target } = await requireOrganizerEditor(event);
		// An existing account only (picked from the search), never the creator twice.
		const found = await usersService.getPublicProfile(data.userId);
		if (!found || found.id === target.userId)
			return event.fail(400, {
				message: t("events.admin.organizers.unknownUser"),
			});
		await organizersService.add(target.id, found.id, user.id);
		return { success: true };
	},
	zod$({ userId: z.string().min(1).max(100) }),
);

export const useRemoveOrganizer = routeAction$(
	async (data, event) => {
		const { event: target } = await requireOrganizerEditor(event);
		await organizersService.remove(target.id, data.userId);
		return { success: true };
	},
	zod$({ userId: z.string().min(1).max(100) }),
);

/**
 * Deletes the event (soft delete) and goes back to the events list. Everyone who runs the event
 * may do it, as from the list before; the ticked box is the confirmation.
 */
export const useDeleteEvent = routeAction$(
	async (_data, event) => {
		const { user, event: target, adminBase } = await requireAdminEvent(event);
		await eventsService.softDelete(target.id, user.id);
		throw event.redirect(303, `${adminBase}/events`);
	},
	zod$({ confirm: z.literal("on") }),
);

/** The event's organisers: its creator, the people added, and (for editors) a search to add one. */
export const AdminEventOrganizers = component$<{ data: AdminOrganizersData }>(
	({ data }) => {
		const add = useAddOrganizer();
		const remove = useRemoveOrganizer();
		const del = useDeleteEvent();
		return (
			<div class="space-y-6">
				<div>
					<h2 class="text-lg font-semibold text-gray-900">
						{t("events.admin.organizers.title")}
					</h2>
					<p class="mt-2 text-gray-600">{t("events.admin.organizers.intro")}</p>
				</div>
				<Card>
					<ul class="divide-y divide-gray-100" data-testid="event-organizers">
						<li class="py-2 flex justify-between">
							<span class="text-gray-900">{data.creator.name}</span>
							<span class="text-xs text-gray-500">
								{t("events.admin.organizers.creator")}
							</span>
						</li>
						{data.organizers.map((o) => (
							<li key={o.id} class="py-2 flex justify-between items-center">
								<span class="text-gray-900">{o.name}</span>
								{data.canEdit && (
									<Form action={remove}>
										<input type="hidden" name="userId" value={o.id} />
										<Button type="submit" size="sm" variant="secondary">
											{t("events.admin.organizers.remove")}
										</Button>
									</Form>
								)}
							</li>
						))}
					</ul>
				</Card>
				{data.canEdit && (
					<Card>
						<h2 class="text-sm font-semibold text-gray-700 mb-2">
							{t("events.admin.organizers.add")}
						</h2>
						<form method="get" class="flex gap-2 mb-3">
							<label for="organizer-search" class="sr-only">
								{t("events.admin.organizers.searchLabel")}
							</label>
							<input
								id="organizer-search"
								type="search"
								name="q"
								value={data.query}
								placeholder={t("events.admin.organizers.searchPlaceholder")}
								class="flex-1 border border-gray-300 rounded px-3 py-2 text-sm"
							/>
							<Button type="submit" variant="secondary">
								{t("events.admin.organizers.search")}
							</Button>
						</form>
						{data.query && data.results.length === 0 && (
							<p class="text-sm text-gray-500">
								{t("events.admin.organizers.noResults")}
							</p>
						)}
						<ul
							class="divide-y divide-gray-100"
							data-testid="organizer-results"
						>
							{data.results.map((u) => (
								<li key={u.id} class="py-2 flex justify-between items-center">
									<span class="text-gray-900">{u.name}</span>
									<Form action={add}>
										<input type="hidden" name="userId" value={u.id} />
										<Button type="submit" size="sm">
											{t("events.admin.organizers.addButton")}
										</Button>
									</Form>
								</li>
							))}
						</ul>
					</Card>
				)}
				<Card>
					<h2 class="text-lg font-semibold text-gray-900">
						{t("events.admin.settings.deleteTitle")}
					</h2>
					<p class="mt-1 mb-3 text-sm text-gray-600">
						{t("events.admin.settings.deleteIntro")}
					</p>
					<Form action={del} class="flex flex-wrap items-center gap-3">
						<label class="flex items-center gap-2 text-sm text-gray-700">
							<input type="checkbox" name="confirm" required />
							{t("events.admin.settings.deleteConfirm")}
						</label>
						<Button type="submit" variant="danger" data-testid="delete-event">
							{t("events.admin.settings.deleteButton")}
						</Button>
					</Form>
				</Card>
			</div>
		);
	},
);
