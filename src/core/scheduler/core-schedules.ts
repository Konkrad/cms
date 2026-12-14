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
	// Newsletter (#40): pushes changed subscriptions to the platform, then sends the issues an
	// admin pressed "Send" on. Does nothing without a configured platform.
	{
		id: "newsletter",
		every: "1m",
		run: async () => {
			await (
				await import("~/core/newsletter/newsletter.service")
			).newsletterService.processQueue();
		},
	},
];
