import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminEventApplications } from "../../../../../../modules/events/admin/applications";
import { loadAdminApplications } from "../../../../../../modules/events/admin/applications-data";
import { AdminEventPeople } from "../../../../../../modules/events/admin/people";
import { loadAdminPeople } from "../../../../../../modules/events/admin/people-data";

export { useDecideApplication } from "../../../../../../modules/events/admin/applications";
export { useMarkCame } from "../../../../../../modules/events/admin/people";
export {
	useAddToTeam,
	useInviteToTeam,
	useRemoveFromTeam,
	useWithdrawTeamInvite,
} from "../../../../../../modules/events/admin/team";

export const useApplications = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminApplications(event)),
);

export const usePeople = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminPeople(event), {
		// The event's people for its organisers: their food preference and photo consent (event
		// requirement answers) for catering and photography; the addresses invited to the team
		// by email (people without an account yet), for whoever may change the team only.
		allow: ["foodPreference", "photoConsentGiven", "email"],
	}),
);

/**
 * An event's People: the applications waiting (application events only), then one table of the
 * team and everyone signed up, with check-in.
 */
export default component$(() => {
	const applications = useApplications();
	const people = usePeople();
	return (
		<div class="space-y-10">
			{applications.value.event.takesApplications && (
				<AdminEventApplications data={applications.value} />
			)}
			<AdminEventPeople data={people.value} />
		</div>
	);
});

export const head: DocumentHead = ({ resolveValue }) => {
	const { event } = resolveValue(usePeople);
	return { title: t("admin.events.people.title", { title: event.title }) };
};
