import { component$, Slot } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { EventFrame } from "../../../../../modules/events/admin/frame";
import { loadAdminEventFrame } from "../../../../../modules/events/admin/frame-data";

export const useEventFrame = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminEventFrame(event)),
);

export default component$(() => {
	const frame = useEventFrame();
	return (
		<EventFrame data={frame.value}>
			<Slot />
		</EventFrame>
	);
});
