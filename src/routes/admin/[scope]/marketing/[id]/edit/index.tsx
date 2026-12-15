import { component$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminMarketingPiece } from "../../../../../../modules/marketing/admin/edit";
import { loadMarketingPiece } from "../../../../../../modules/marketing/admin/edit-data";

export { useSavePiece } from "../../../../../../modules/marketing/admin/edit";

export const usePiece = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadMarketingPiece(event)),
);

export default component$(() => {
	const data = usePiece();
	return <AdminMarketingPiece data={data.value} />;
});
