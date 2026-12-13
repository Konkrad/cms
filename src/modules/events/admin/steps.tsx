import { component$ } from "@qwik.dev/core";
import { t } from "~/core/ui";
import type { AdminEventStepsData } from "./steps-data";

const CIRCLE: Record<string, string> = {
	done: "bg-green-600 text-white border-green-600",
	now: "bg-white text-primary border-primary ring-4 ring-primary/15",
	later: "bg-white text-gray-400 border-gray-300",
};

/**
 * The event's way from draft to debrief as one row of numbered steps: done (a check), now
 * (highlighted, with its link) or later (grey). On narrow screens the steps stack.
 */
export const AdminEventSteps = component$<{ data: AdminEventStepsData }>(
	({ data }) => (
		<section
			class="rounded-lg bg-white p-5 shadow-sm"
			data-testid="event-steps"
			aria-label={t("events.admin.steps.title")}
		>
			<ol
				class="grid gap-4 md:gap-2"
				style={{
					gridTemplateColumns: `repeat(auto-fit, minmax(9rem, 1fr))`,
				}}
			>
				{data.steps.map((step, i) => (
					<li
						key={step.id}
						data-step={step.id}
						data-state={step.state}
						aria-current={step.state === "now" ? "step" : undefined}
						class="relative flex gap-3 md:flex-col md:gap-2"
					>
						{/* The line to the next step (wide screens). */}
						{i < data.steps.length - 1 && (
							<span
								aria-hidden="true"
								class={[
									"absolute left-8 right-0 top-4 hidden h-0.5 md:block",
									step.state === "done" ? "bg-green-600" : "bg-gray-200",
								]}
							/>
						)}
						<span
							class={[
								"relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold",
								CIRCLE[step.state],
							]}
						>
							{step.state === "done" ? "✓" : i + 1}
						</span>
						<span class="min-w-0">
							<span
								class={[
									"block text-sm font-semibold",
									step.state === "later" ? "text-gray-500" : "text-gray-900",
								]}
							>
								{step.title}
							</span>
							{step.href ? (
								<a
									href={step.href}
									class="block text-sm text-primary hover:underline"
								>
									{step.detail}
								</a>
							) : (
								<span class="block text-sm text-gray-500">{step.detail}</span>
							)}
						</span>
					</li>
				))}
			</ol>
		</section>
	),
);
