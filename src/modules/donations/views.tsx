import { component$ } from "@qwik.dev/core";
import type { DonateData } from "~/contracts/donations";
import type { PageViews } from "~/core";
import { t } from "~/core/ui";
import { DonateView } from "~theme/routes/donations/DonateView";
import { useDonate } from "./actions";

const DonatePage = component$<{ data: DonateData }>(({ data }) => {
	const donate = useDonate();
	return <DonateView data={data} donate={donate} />;
});

export const donationsViews: PageViews = {
	"donations.donate": {
		view: DonatePage,
		head: () => ({ title: t("donations.views.title") }),
	},
};
