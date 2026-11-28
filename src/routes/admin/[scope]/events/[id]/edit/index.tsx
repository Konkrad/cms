import { component$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminEventEdit } from "../../../../../../modules/events/admin/edit";
import { loadAdminEventEdit } from "../../../../../../modules/events/admin/edit-data";
import { loadEditEventContext } from "../../../../../../modules/events/admin/new-data";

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

export default component$(() => {
	const groupContext = useGroupContext();
	const eventData = useEventData();
	return (
		<AdminEventEdit
			groupContext={groupContext.value}
			eventData={eventData.value}
		/>
	);
});
