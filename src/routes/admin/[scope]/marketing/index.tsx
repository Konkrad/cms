import { component$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminMarketing } from "../../../../modules/marketing/admin/marketing";
import { loadMarketing } from "../../../../modules/marketing/admin/marketing-data";

export {
	useDeletePiece,
	useRetryPost,
	useSavePiece,
} from "../../../../modules/marketing/admin/marketing";

export const useMarketing = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadMarketing(event)),
);

export default component$(() => {
	const data = useMarketing();
	return <AdminMarketing data={data.value} />;
});
