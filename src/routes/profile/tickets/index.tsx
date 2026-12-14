import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { getCurrentUserData, requireAuth } from "~/core/auth/server-auth";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { ProfileFrame } from "~theme/routes/profile/ProfileFrame";
import { profileFrame } from "../../../core/registry/profile-frame";
import { ProfileTickets } from "../../../modules/events/profile-tickets";
import { loadUserDashboard } from "../../../modules/events/profile-tickets-data";

export {
	useRefundOwnOrder,
	useUpdateParticipants,
} from "../../../modules/events/profile-tickets";

export const useUserDashboard = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadUserDashboard(event), {
		// The viewer's OWN tickets: the QR wall renders each ticket's QR code.
		allow: ["qrCodeUuid"],
	}),
);

/** The personal pages' frame (tabs, profile link); this page's title is its tab's label. */
export const useTicketsFrame = routeLoader$(async (event) => {
	await requireAuth(event);
	const user = await getCurrentUserData(event);
	if (!user) throw event.redirect(302, "/login");
	return profileFrame(user);
});

export default component$(() => {
	const dashboard = useUserDashboard();
	const frame = useTicketsFrame();
	const path = "/profile/tickets";
	return (
		<ProfileFrame
			title={
				frame.value.moduleTabs.find((tab) => tab.url === path)?.label ?? ""
			}
			active={path}
			frame={frame.value}
		>
			<ProfileTickets dashboard={dashboard.value} />
		</ProfileFrame>
	);
});

export const head: DocumentHead = ({ resolveValue }) => ({
	title:
		resolveValue(useTicketsFrame).moduleTabs.find(
			(tab) => tab.url === "/profile/tickets",
		)?.label ?? "",
});
