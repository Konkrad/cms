import { t } from "~/core/i18n";
import type { PaymentLine } from "~/core/payments/schema";
import { env } from "~/env";

/** The largest donation accepted in one payment, in minor units (10,000 in the main unit). */
export const MAX_DONATION = 1_000_000;

/**
 * Donations (#72): an amount the payer chooses, carried as a payment line marked `donation`
 * (in a ticket order, or alone on the donation page). Core keeps no separate table: a
 * payment's donation is the sum of its donation lines. Server-only.
 */
export const donations = {
	/** The amount suggested, in minor units; 0 when checkouts should not ask. */
	suggested(): number {
		return Math.round(env.DONATION_SUGGESTED_AMOUNT * 100);
	},

	/**
	 * A donation amount from a form, in minor units: a whole number from 0 to `MAX_DONATION`.
	 * Null for anything else (the action refuses it).
	 */
	parse(value: unknown): number | null {
		const amount = typeof value === "number" ? value : Number(value);
		if (!Number.isInteger(amount) || amount < 0 || amount > MAX_DONATION)
			return null;
		return amount;
	},

	/** The payment line for a donation of `amount` minor units. */
	line(amount: number): PaymentLine {
		return {
			label: t("core.donations.line"),
			amount,
			quantity: 1,
			donation: true,
		};
	},

	/** How much of these lines is a donation, in minor units. */
	amountOf(lines: readonly PaymentLine[]): number {
		return lines
			.filter((line) => line.donation)
			.reduce((sum, line) => sum + line.amount * line.quantity, 0);
	},
};
