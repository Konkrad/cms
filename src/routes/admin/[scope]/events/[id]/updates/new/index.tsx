import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminEventUpdateNew } from "../../../../../../../modules/events/admin/updates";
import { loadAdminEventUpdateNew } from "../../../../../../../modules/events/admin/updates-data";

export {
	useCreateEventArticle,
	useCreateEventNote,
} from "../../../../../../../modules/events/admin/updates";

export const useEventUpdateNew = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminEventUpdateNew(event)),
);

export default component$(() => {
	const data = useEventUpdateNew();
	return <AdminEventUpdateNew data={data.value} />;
});

export const head: DocumentHead = ({ resolveValue }) => {
	const { type } = resolveValue(useEventUpdateNew);
	return {
		title:
			type === "article"
				? t("admin.events.updates.writeArticle")
				: t("admin.events.updates.writeNote"),
	};
};
