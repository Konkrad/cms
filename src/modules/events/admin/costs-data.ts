import type { RequestEventLoader } from "@qwik.dev/router";
import { eventCostsService } from "../services/costs";
import { requireAdminEvent } from "./event-guards";

/** Server-only: import from route loaders only, never from components. */
export async function loadAdminCosts(event: RequestEventLoader) {
	const { event: target } = await requireAdminEvent(event);
	const [costs, totals] = await Promise.all([
		eventCostsService.list(target.id),
		eventCostsService.totals([target.id]),
	]);
	return {
		event: { id: target.id, title: target.title },
		costs: costs.map((c) => ({
			id: c.id,
			category: c.category,
			description: c.description,
			amount: c.amount,
		})),
		totals,
	};
}

export type AdminCostsData = Awaited<ReturnType<typeof loadAdminCosts>>;
