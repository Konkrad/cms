import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminEventCosts } from "../../../../../../modules/events/admin/costs";
import { loadAdminCosts } from "../../../../../../modules/events/admin/costs-data";

export {
	useAddCost,
	useRemoveCost,
} from "../../../../../../modules/events/admin/costs";

export const useCosts = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminCosts(event)),
);

/** An event's Costs: its cost report next to what its tickets brought in. */
export default component$(() => {
	const costs = useCosts();
	return <AdminEventCosts data={costs.value} />;
});

export const head: DocumentHead = ({ resolveValue }) => {
	const { event } = resolveValue(useCosts);
	return { title: t("admin.events.costs.title", { title: event.title }) };
};
