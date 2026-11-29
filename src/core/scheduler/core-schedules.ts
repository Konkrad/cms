import type { ScheduleDefinition } from "~/core/scheduler/define";

/** Recurring jobs of core itself (same shape as a manifest's `schedules`). */
export const coreSchedules: ScheduleDefinition[] = [
	// Spec 4.7: checkouts never completed are marked expired after
	// PAYMENTS_CHECKOUT_EXPIRY_MINUTES and the owning module's `onExpired` is called.
	{
		id: "payments-expiry",
		every: "1h",
		run: async ({ now }) => {
			// Lazy: the payments core loads the provider adapter.
			await (await import("~/core/payments/payments")).expireStalePayments(now);
		},
	},
	// Search (#57): words of articles written before the index existed, and the vectors of new
	// or changed articles (made here, so saving an article never waits for the model).
	{
		id: "search-index",
		every: "1m",
		run: async () => {
			await (
				await import("~/core/search/search-index.service")
			).searchIndexService.indexPending();
		},
	},
];
