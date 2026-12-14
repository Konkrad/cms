import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminEventTransactions } from "../../../../../../modules/events/admin/transactions";
import { loadAdminTransactions } from "../../../../../../modules/events/admin/transactions-data";

export { useRefundOrder } from "../../../../../../modules/events/admin/transactions";

export const useTransactions = routeLoader$(async (event) =>
	assertNoPrivateFields(await loadAdminTransactions(event), {
		// Admin transactions: the buyer's email for payment support/reconciliation.
		allow: ["email"],
	}),
);

/** An event's Orders (only shown when it sells tickets): orders and revenue. */
export default component$(() => {
	const data = useTransactions();
	return <AdminEventTransactions data={data.value} />;
});

export const head: DocumentHead = {
	title: t("admin.events.orders.title"),
};
