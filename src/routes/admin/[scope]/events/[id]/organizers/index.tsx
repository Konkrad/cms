import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminEventOrganizers } from "../../../../../../modules/events/admin/organizers";
import { loadAdminOrganizers } from "../../../../../../modules/events/admin/organizers-data";

export {
	useAddOrganizer,
	useDeleteEvent,
	useRemoveOrganizer,
} from "../../../../../../modules/events/admin/organizers";

export const useOrganizers = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminOrganizers(event)),
);

export default component$(() => {
	const data = useOrganizers();
	return <AdminEventOrganizers data={data.value} />;
});

export const head: DocumentHead = ({ resolveValue }) => {
	const { event } = resolveValue(useOrganizers);
	return { title: t("admin.events.organizers.title", { title: event.title }) };
};
