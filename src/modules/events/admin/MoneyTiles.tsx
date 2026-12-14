import { component$ } from "@qwik.dev/core";
import { formatCurrency, t } from "~/core/ui";

/** Income from paid orders, reported costs and the balance, in EUR (#117). Client-safe. */
export const MoneyTiles = component$<{
	income: number;
	costs: number;
	balance: number;
	testId?: string;
}>(({ income, costs, balance, testId }) => (
	<dl class="grid flex-1 grid-cols-3 gap-4" data-testid={testId}>
		{(
			[
				[t("events.admin.costs.income"), income],
				[t("events.admin.costs.costs"), costs],
				[t("events.admin.costs.balance"), balance],
			] as const
		).map(([label, value]) => (
			<div key={label} class="rounded-lg bg-white p-4 shadow-sm">
				<dt class="text-sm text-gray-600">{label}</dt>
				<dd class="text-2xl font-bold tabular-nums text-gray-900">
					{formatCurrency(value, "EUR")}
				</dd>
			</div>
		))}
	</dl>
));
