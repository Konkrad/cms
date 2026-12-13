import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { requireModuleAdmin } from "~/core";
import { t } from "~/core/i18n";
import { EventsListFrame } from "../../../../../modules/events/admin/list";
import { StatisticsEvents } from "../../../../../modules/events/slots";

/** The events list's Statistics tab: the same figures as the events part of the statistics page. */
export const useEventsStatistics = routeLoader$(async (event) => {
	const { scope, isRoot, adminBase } = await requireModuleAdmin(event, {
		module: "events",
	});
	return { scopeId: scope.id, adminBase, includeBelow: isRoot };
});

export default component$(() => {
	const data = useEventsStatistics();
	return (
		<EventsListFrame adminBase={data.value.adminBase} tab="statistics">
			<StatisticsEvents
				scopeId={data.value.scopeId}
				adminBase={data.value.adminBase}
				includeBelow={data.value.includeBelow}
				compare={null}
				showTitle={false}
			/>
		</EventsListFrame>
	);
});

export const head: DocumentHead = {
	title: t("admin.events.listStatistics.title"),
};
