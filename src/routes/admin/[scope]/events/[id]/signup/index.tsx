import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminEventSignup } from "../../../../../../modules/events/admin/signup";
import { loadAdminEventSignup } from "../../../../../../modules/events/admin/signup-data";

export {
	useCreateInventoryGroup,
	useCreateProduct,
	useUpdateInventoryGroup,
} from "../../../../../../modules/events/admin/products";
export { useSaveSignup } from "../../../../../../modules/events/admin/signup";

export const useEventSignup = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminEventSignup(event)),
);

/** An event's Sign-up: how people sign up, then its ticket groups and products. */
export default component$(() => {
	const data = useEventSignup();
	return <AdminEventSignup data={data.value} />;
});

export const head: DocumentHead = {
	title: t("admin.events.signup.title"),
};
