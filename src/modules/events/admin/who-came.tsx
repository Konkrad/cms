import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, z, zod$ } from "@qwik.dev/router";
import { Button, Card, t } from "~/core/ui";
import { attendanceService, parsePersonKey } from "../services/attendance";
import { requireAdminEvent } from "./event-guards";
import type { AdminWhoCameData } from "./who-came-data";

/**
 * Marks or unmarks one signed-up person as having come (organisers and the scope's managers).
 * A scanned ticket stays scanned; only joins and manual marks can be undone.
 */
export const useMarkCame = routeAction$(
	async (data, event) => {
		const { user, event: target } = await requireAdminEvent(event);
		const person = parsePersonKey(data.person);
		// Only people signed up for this event can be marked (never a free-form id).
		if (!person || !(await attendanceService.isSignedUp(target.id, person)))
			return event.fail(400, {
				message: t("events.admin.whoCame.unknownPerson"),
			});
		if (data.came === "1")
			await attendanceService.record(target.id, person, "manual", user.id);
		else await attendanceService.unmark(target.id, person);
		return { success: true };
	},
	zod$({ person: z.string().min(3).max(200), came: z.enum(["0", "1"]) }),
);

const VIA_LABEL = {
	scan: () => t("events.admin.whoCame.viaScan"),
	join: () => t("events.admin.whoCame.viaJoin"),
	manual: () => t("events.admin.whoCame.viaManual"),
};

/** Everyone signed up, whether they came (scan, join link or marked) and a switch to mark them. */
export const AdminEventWhoCame = component$<{ data: AdminWhoCameData }>(
	({ data }) => {
		const mark = useMarkCame();
		return (
			<div class="container mx-auto px-4 py-8 max-w-7xl space-y-6">
				<div>
					<h1 class="text-3xl font-bold text-gray-900">
						{t("events.admin.whoCame.title", { title: data.event.title })}
					</h1>
					<p class="mt-2 text-gray-600">{t("events.admin.whoCame.intro")}</p>
				</div>
				<p class="text-sm text-gray-700" data-testid="who-came-count">
					{t("events.admin.whoCame.count", {
						came: data.came,
						count: data.people.length,
					})}
				</p>
				<Card>
					{data.people.length === 0 ? (
						<p class="text-gray-500 py-4">{t("events.admin.whoCame.nobody")}</p>
					) : (
						<table class="min-w-full text-sm" data-testid="who-came">
							<thead>
								<tr class="text-left text-gray-500">
									<th class="font-medium py-2">
										{t("events.admin.whoCame.person")}
									</th>
									<th class="font-medium py-2">
										{t("events.admin.whoCame.signedUp")}
									</th>
									<th class="font-medium py-2">
										{t("events.admin.whoCame.came")}
									</th>
									<th class="py-2" />
								</tr>
							</thead>
							<tbody>
								{data.people.map((p) => (
									<tr key={p.key} class="border-t border-gray-100">
										<td class="py-2 text-gray-900">
											{p.name}
											{!p.hasAccount && (
												<span class="text-xs text-gray-500 ml-1">
													{t("events.admin.whoCame.noAccount")}
												</span>
											)}
										</td>
										<td class="py-2 text-gray-700">
											{p.hasTicket
												? t("events.admin.whoCame.ticket")
												: t("events.admin.whoCame.yes")}
										</td>
										<td class="py-2 text-gray-700">
											{p.cameVia ? VIA_LABEL[p.cameVia]() : "–"}
										</td>
										<td class="py-2 text-right">
											{p.cameVia !== "scan" && (
												<Form action={mark}>
													<input type="hidden" name="person" value={p.key} />
													<input
														type="hidden"
														name="came"
														value={p.cameVia ? "0" : "1"}
													/>
													<Button
														type="submit"
														size="sm"
														variant={p.cameVia ? "secondary" : "primary"}
													>
														{p.cameVia
															? t("events.admin.whoCame.unmark")
															: t("events.admin.whoCame.mark")}
													</Button>
												</Form>
											)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					)}
				</Card>
			</div>
		);
	},
);
