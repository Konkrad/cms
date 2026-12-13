import { t } from "~/core/ui";

type BadgeVariant = "default" | "success" | "warning" | "error" | "info";

/** A cycle's status as the admin shows it: label and badge colour. */
export const CYCLE_STATUS: Record<
	string,
	{ label: () => string; variant: BadgeVariant }
> = {
	draft: { label: () => t("elections.status.draft"), variant: "default" },
	open: { label: () => t("elections.status.open"), variant: "success" },
	voting: { label: () => t("elections.status.voting"), variant: "info" },
	closed: { label: () => t("elections.status.closed"), variant: "default" },
};

/** An application's status as the admin shows it. */
export const APPLICATION_STATUS: Record<
	string,
	{ label: () => string; variant: BadgeVariant }
> = {
	pending: {
		label: () => t("elections.applicationStatus.pending"),
		variant: "warning",
	},
	approved: {
		label: () => t("elections.applicationStatus.approved"),
		variant: "success",
	},
	rejected: {
		label: () => t("elections.applicationStatus.rejected"),
		variant: "error",
	},
};
