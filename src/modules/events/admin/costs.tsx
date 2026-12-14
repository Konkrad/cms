import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, z, zod$ } from "@qwik.dev/router";
import {
	AdminTable,
	ConfirmButton,
	FormDialog,
	formatCurrency,
	Input,
	ROW_MENU_DANGER,
	RowMenu,
	Select,
	t,
} from "~/core/ui";
import { EVENT_COST_CATEGORIES } from "../schema/event-costs";
import { eventCostsService } from "../services/costs";
import type { AdminCostsData } from "./costs-data";
import { requireAdminEvent } from "./event-guards";
import { MoneyTiles } from "./MoneyTiles";

const CATEGORY_LABEL: Record<
	(typeof EVENT_COST_CATEGORIES)[number],
	() => string
> = {
	venue: () => t("events.admin.costs.category.venue"),
	food: () => t("events.admin.costs.category.food"),
	material: () => t("events.admin.costs.category.material"),
	travel: () => t("events.admin.costs.category.travel"),
	other: () => t("events.admin.costs.category.other"),
};

export const useAddCost = routeAction$(
	async (data, requestEvent) => {
		const { user, event } = await requireAdminEvent(requestEvent);
		await eventCostsService.add({
			eventId: event.id,
			category: data.category,
			description: data.description,
			amount: data.amount,
			createdBy: user.id,
		});
		return { success: true };
	},
	zod$({
		category: z.enum(EVENT_COST_CATEGORIES),
		description: z.string().trim().min(1).max(200),
		amount: z.coerce.number().positive().max(1_000_000),
	}),
);

export const useRemoveCost = routeAction$(
	async (data, requestEvent) => {
		const { event } = await requireAdminEvent(requestEvent);
		if (!(await eventCostsService.remove(event.id, data.costId)))
			return requestEvent.fail(404, {
				message: t("events.admin.costs.notFound"),
			});
		return { success: true };
	},
	zod$({ costId: z.string().min(1) }),
);

const euro = (amount: number) => formatCurrency(amount, "EUR");

/**
 * An event's Costs tab (#117): the cost report its organisers fill in after (or before) the
 * event, next to what its paid orders brought in, so the board sees what the event really cost.
 */
export const AdminEventCosts = component$<{ data: AdminCostsData }>(
	({ data }) => {
		const addAction = useAddCost();
		const removeAction = useRemoveCost();
		const { totals } = data;
		return (
			<div class="space-y-4">
				<div class="flex items-start justify-between gap-4">
					<MoneyTiles
						income={totals.income}
						costs={totals.costs}
						balance={totals.balance}
						testId="event-cost-totals"
					/>
					<FormDialog
						label={t("events.admin.costs.add")}
						submitLabel={t("events.admin.costs.add")}
						action={addAction}
						testId="add-cost"
					>
						<Select
							name="category"
							label={t("events.admin.costs.categoryLabel")}
							required
						>
							{EVENT_COST_CATEGORIES.map((c) => (
								<option key={c} value={c}>
									{CATEGORY_LABEL[c]()}
								</option>
							))}
						</Select>
						<Input
							type="text"
							name="description"
							required
							maxLength={200}
							label={t("events.admin.costs.description")}
						/>
						<Input
							type="number"
							name="amount"
							required
							min="0.01"
							step="0.01"
							label={t("events.admin.costs.amount")}
						/>
					</FormDialog>
				</div>
				<p class="text-sm text-gray-600">{t("events.admin.costs.intro")}</p>
				<AdminTable
					testId="event-costs"
					columns={[
						{ label: t("events.admin.costs.categoryLabel") },
						{ label: t("events.admin.costs.description") },
						{ label: t("events.admin.costs.amount"), class: "text-right" },
						{ label: t("events.admin.costs.actions"), srOnly: true },
					]}
					empty={data.costs.length === 0 ? t("events.admin.costs.none") : null}
				>
					<tbody>
						{data.costs.map((cost) => (
							<tr key={cost.id}>
								<td>{CATEGORY_LABEL[cost.category]()}</td>
								<td>{cost.description}</td>
								<td class="text-right tabular-nums">{euro(cost.amount)}</td>
								<td class="text-right">
									<RowMenu name={cost.description}>
										<Form action={removeAction}>
											<input type="hidden" name="costId" value={cost.id} />
											<ConfirmButton
												question={t("events.admin.costs.confirmRemove", {
													description: cost.description,
												})}
												label={t("events.admin.costs.remove")}
												class={ROW_MENU_DANGER}
											>
												{t("events.admin.costs.remove")}
											</ConfirmButton>
										</Form>
									</RowMenu>
								</td>
							</tr>
						))}
					</tbody>
				</AdminTable>
			</div>
		);
	},
);
