import {
	definePage,
	donations,
	getServerSession,
	type PaymentStatus,
	payments,
} from "~/core";

/** Amounts offered as buttons, in minor units, besides the suggested one. */
const PRESETS = [500, 1000, 2500, 5000];

export const donatePage = definePage({
	id: "donations.donate",
	path: "/donate",
	async load(event) {
		const user = await getServerSession(event);
		const suggested = donations.suggested() || PRESETS[0];
		// Back from the provider (`?payment=<id>`): the status core knows from the webhook;
		// the return itself proves nothing.
		const paymentId = event.url.searchParams.get("payment");
		const owned =
			paymentId && user
				? await payments.statusForOwner(paymentId, user.id)
				: undefined;
		const payment: { status: PaymentStatus; canceled: boolean } | null = owned
			? {
					status: owned.status,
					canceled: event.url.searchParams.has("canceled"),
				}
			: null;
		return {
			isLoggedIn: !!user,
			enabled: payments.enabled(),
			suggested,
			presets: [...new Set([suggested, ...PRESETS])].sort((a, b) => a - b),
			payment,
		};
	},
});

export const donationsPages = [donatePage];
