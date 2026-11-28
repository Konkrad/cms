import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminEventWhoCame } from "../../../../../../modules/events/admin/who-came";
import { loadAdminWhoCame } from "../../../../../../modules/events/admin/who-came-data";

export { useMarkCame } from "../../../../../../modules/events/admin/who-came";

export const useWhoCame = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminWhoCame(event)),
);

export default component$(() => {
	const data = useWhoCame();
	return <AdminEventWhoCame data={data.value} />;
});

export const head: DocumentHead = ({ resolveValue }) => {
	const { event } = resolveValue(useWhoCame);
	return { title: t("admin.events.whoCame.title", { title: event.title }) };
};
