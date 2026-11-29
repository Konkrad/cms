import { component$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { loadAdminQualifications } from "../../../../modules/qualifications/admin/data";
import { AdminQualifications } from "../../../../modules/qualifications/admin/qualifications";

export {
	useCreateType,
	useDeleteType,
	useGenerateToken,
	useRevokeToken,
	useSetTypeSearchable,
} from "../../../../modules/qualifications/admin/actions";

export const useQualificationsData = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminQualifications(event)),
);

export default component$(() => {
	const data = useQualificationsData();
	return <AdminQualifications data={data.value} />;
});
