import { component$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminMarketingList } from "../../../../modules/marketing/admin/list";
import { loadMarketingList } from "../../../../modules/marketing/admin/list-data";

export {
	useDeletePiece,
	useRetryPost,
} from "../../../../modules/marketing/admin/list";

export const useMarketing = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadMarketingList(event)),
);

export default component$(() => {
	const data = useMarketing();
	return <AdminMarketingList data={data.value} />;
});
