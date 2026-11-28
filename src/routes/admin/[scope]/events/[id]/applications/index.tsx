import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminEventApplications } from "../../../../../../modules/events/admin/applications";
import { loadAdminApplications } from "../../../../../../modules/events/admin/applications-data";

export { useDecideApplication } from "../../../../../../modules/events/admin/applications";

export const useApplications = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminApplications(event)),
);

export default component$(() => {
	const data = useApplications();
	return <AdminEventApplications data={data.value} />;
});

export const head: DocumentHead = ({ resolveValue }) => {
	const { event } = resolveValue(useApplications);
	return {
		title: t("admin.events.applications.title", { title: event.title }),
	};
};
