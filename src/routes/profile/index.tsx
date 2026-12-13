import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import type { PersonalHomeData } from "~/contracts/home";
import type { MyThingsFilter } from "~/contracts/notifications";
import { getCurrentUserData, requireAuth } from "~/core/auth/server-auth";
import { communityNews } from "~/core/content/community-news";
import { t } from "~/core/i18n";
import { listUpdates } from "~/core/notifications/updates";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { PersonalHomeView } from "~theme/routes/profile/PersonalHomeView";
import { useMarkAllUpdatesRead } from "../../core/notifications/profile/useMarkAllUpdatesRead";
import { ModuleSlot } from "../../core/registry/ModuleSlot";
import { profileFrame } from "../../core/registry/profile-frame";
import { MY_THINGS_FILTERS, myThings } from "../../core/registry/things";

// Re-export so Qwik City registers the action for this route (relative path: see useUpdateName.ts).
export { useMarkAllUpdatesRead };

/** How many updates and community posts the side column shows. */
const SIDE_ITEMS = 8;

/**
 * The viewer's personal home: their things as cards (what waits for them first), their latest
 * updates and news from their communities. Their profile page (what members see) is separate.
 */
export const usePersonalHome = routeLoader$(
	async (event): Promise<PersonalHomeData> => {
		await requireAuth(event);
		const user = await getCurrentUserData(event);
		if (!user) throw event.redirect(302, "/login");
		const show = event.url.searchParams.get("show") as MyThingsFilter | null;
		const filter: MyThingsFilter =
			show && MY_THINGS_FILTERS.includes(show) ? show : "all";
		const page = Number.parseInt(event.url.searchParams.get("page") ?? "1", 10);

		const [things, updates, news] = await Promise.all([
			myThings(user, filter, Number.isFinite(page) ? page : 1),
			listUpdates(user.id, SIDE_ITEMS),
			communityNews(user, SIDE_ITEMS),
		]);
		return assertNoPrivateFields({
			firstName: user.name ?? "",
			frame: profileFrame(user),
			things,
			updates,
			news,
		});
	},
);

export default component$(() => {
	const data = usePersonalHome();
	return (
		<PersonalHomeView
			{...data.value}
			markAllUpdatesReadAction={useMarkAllUpdatesRead()}
		>
			<ModuleSlot q:slot="sections" name="profile.sections" props={{}} />
		</PersonalHomeView>
	);
});

export const head: DocumentHead = { title: t("core.profile.homeTitle") };
