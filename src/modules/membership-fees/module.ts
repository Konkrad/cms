import { defineModule } from "~/core";
import { membershipFeesNotifications } from "./notifications";
import { membershipFeesPages } from "./pages";
import membershipFeesSchema from "./schema";
import { membershipFeesSettings } from "./settings";

/**
 * Membership fees (#125): members pay a recurring fee (a subscription through core's payments)
 * and hold a membership tier while it runs. Off until a fee is configured.
 */
export const membershipFeesModule = defineModule({
	id: "membership-fees",
	schema: membershipFeesSchema,
	settings: membershipFeesSettings,
	pages: membershipFeesPages,
	notifications: membershipFeesNotifications,
	userThings: async (user) => (await import("./things")).membershipThings(user),
	// `payments.create({ module: "membership-fees" }, { kind: "fee", mode: "subscription" })` in
	// actions.ts; handlers lazy like every module's.
	payments: {
		fee: {
			onPaid: async (p, ctx) => (await import("./payments")).onFeePaid(p, ctx),
			onFailed: async (p) => (await import("./payments")).onFeeAbandoned(p),
			onExpired: async (p) => (await import("./payments")).onFeeAbandoned(p),
			onRenewed: async (p) => (await import("./payments")).onFeeRenewed(p),
			onPaymentFailed: async (p) =>
				(await import("./payments")).onFeePaymentFailed(p),
			onCanceled: async (p, ctx) =>
				(await import("./payments")).onFeeCanceled(p, ctx),
		},
	},
});
