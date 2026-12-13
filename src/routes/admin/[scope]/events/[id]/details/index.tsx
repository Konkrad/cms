import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { DeleteEventCard } from "../../../../../../modules/events/admin/delete-event";
import { AdminEventEdit } from "../../../../../../modules/events/admin/edit";
import { loadAdminEventEdit } from "../../../../../../modules/events/admin/edit-data";
import { loadEditEventContext } from "../../../../../../modules/events/admin/new-data";

export { useDeleteEvent } from "../../../../../../modules/events/admin/delete-event";
export { useEditEvent } from "../../../../../../modules/events/admin/edit";

export const useGroupContext = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadEditEventContext(event)),
);

export const useEventData = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminEventEdit(event), {
		// The event venue's coordinates (shown/edited by admins), not a person's location, and
		// the online meeting address the organisers set (participants get personal links).
		allow: ["latitude", "longitude", "onlineUrl"],
	}),
);

/** An event's Details: what the event is (content, when and where, visibility), and deleting it. */
export default component$(() => {
	const groupContext = useGroupContext();
	const eventData = useEventData();
	return (
		<div class="space-y-10">
			<AdminEventEdit
				groupContext={groupContext.value}
				eventData={eventData.value}
			/>
			<DeleteEventCard />
		</div>
	);
});

export const head: DocumentHead = ({ resolveValue }) => {
	const event = resolveValue(useEventData);
	return { title: t("admin.events.details.title", { title: event.title }) };
};
