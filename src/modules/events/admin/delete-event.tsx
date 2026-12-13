import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, z, zod$ } from "@qwik.dev/router";
import { Button, Card, t } from "~/core/ui";
import { eventsService } from "../services/events";
import { requireAdminEvent } from "./event-guards";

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

/** The last part of an event's Details tab. */
export const DeleteEventCard = component$(() => {
	const del = useDeleteEvent();
	return (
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
	);
});
