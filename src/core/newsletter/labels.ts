import { t } from "~/core/i18n";
import type { NewsletterStatus } from "~/core/newsletter/schema";

/** Badge colour of each newsletter status in the admin. */
export const newsletterStatusBadge: Record<
	NewsletterStatus,
	"default" | "info" | "success" | "error"
> = {
	draft: "default",
	queued: "info",
	sent: "success",
	failed: "error",
};

export const newsletterStatusLabel = (status: NewsletterStatus): string =>
	({
		draft: t("admin.newsletter.status.draft"),
		queued: t("admin.newsletter.status.queued"),
		sent: t("admin.newsletter.status.sent"),
		failed: t("admin.newsletter.status.failed"),
	})[status];
