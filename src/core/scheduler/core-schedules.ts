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
	// Search (#57): words of articles written another way than through the articles service
	// (before search existed, imports); saved articles are indexed at once.
	{
		id: "search-index",
		every: "1m",
		run: async () => {
			await (
				await import("~/core/search/search-index.service")
			).searchIndexService.indexPending();
		},
	},
	// Profile values (#147): marked answers of results written another way (seeds, imports) and
	// of forms whose marks changed; saved results are written at once.
	{
		id: "profile-values",
		every: "1m",
		run: async () => {
			await (
				await import("~/core/forms/profile-values.service")
			).profileValuesService.syncPending();
		},
	},
];
