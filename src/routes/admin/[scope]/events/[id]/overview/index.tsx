import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminEventReview } from "../../../../../../modules/events/admin/review";
import { loadAdminEventReview } from "../../../../../../modules/events/admin/review-data";
import { AdminEventStatistics } from "../../../../../../modules/events/admin/statistics";
import { loadAdminEventStatistics } from "../../../../../../modules/events/admin/statistics-data";
import { AdminEventSteps } from "../../../../../../modules/events/admin/steps";
import { loadAdminEventSteps } from "../../../../../../modules/events/admin/steps-data";

export {
	useSubmitDebrief,
	useSubmitProposal,
} from "../../../../../../modules/events/admin/review";

export const useEventReview = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminEventReview(event)),
);

export const useEventSteps = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminEventSteps(event)),
);

export const useEventStatistics = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminEventStatistics(event)),
);

/** An event's Overview: its steps from draft to debrief, what needs the viewer, then the figures. */
export default component$(() => {
	const steps = useEventSteps();
	const review = useEventReview();
	const statistics = useEventStatistics();
	return (
		<div class="space-y-8">
			<AdminEventSteps data={steps.value} />
			<AdminEventReview data={review.value} />
			<AdminEventStatistics data={statistics.value} />
		</div>
	);
});

export const head: DocumentHead = ({ resolveValue }) => {
	const { event } = resolveValue(useEventReview);
	return { title: t("admin.events.overview.title", { title: event.title }) };
};
