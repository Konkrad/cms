import { routeAction$, z, zod$ } from "@qwik.dev/router";
import { donations, payments, requireModuleAuth, t } from "~/core";

/**
 * Starts a donation (#72): one payment line of the amount the person chose, then on to the
 * provider's page. The amount is the donor's own choice, checked for range here.
 */
export const useDonate = routeAction$(
	async (data, event) => {
		const user = await requireModuleAuth(event, "donations");
		const amount = donations.parse(Math.round(data.amount * 100));
		if (!amount)
			return event.fail(400, { message: t("donations.actions.invalidAmount") });
		if (!payments.enabled())
			return event.fail(400, { message: t("donations.actions.unavailable") });
		const payment = await payments.create(
			{ module: "donations" },
			{
				kind: "donation",
				refId: crypto.randomUUID(),
				userId: user.id,
				lines: [donations.line(amount)],
				successPath: "/donate",
				cancelPath: "/donate?canceled=1",
			},
		);
		throw event.redirect(303, payment.url);
	},
	zod$({ amount: z.coerce.number().positive() }),
);
