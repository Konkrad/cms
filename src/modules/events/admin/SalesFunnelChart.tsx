import { component$ } from "@qwik.dev/core";
import { formatDate, formatNumber, t } from "~/core/ui";
import type { SalesDay, SalesFunnel } from "../services/statistics";

type Props = {
	funnel: SalesFunnel;
	timeline: SalesDay[];
	/** The event's start (ISO), marked on the timeline when it falls inside. */
	eventStart: string;
};

const W = 720;
const H = 220;
const PAD = { top: 12, right: 12, bottom: 28, left: 40 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

/** The funnel steps, back to front: one hue, light to dark (each step is part of the one before). */
const STEPS = [
	{ key: "interested", fill: "#dbeafe", line: "#93c5fd" },
	{ key: "checkout", fill: "#93c5fd", line: "#3b82f6" },
	{ key: "bought", fill: "#2563eb", line: "#1e40af" },
] as const;

type StepKey = (typeof STEPS)[number]["key"];

const stepLabel = (key: StepKey) =>
	({
		interested: t("events.admin.statistics.funnel.interested"),
		checkout: t("events.admin.statistics.funnel.checkout"),
		bought: t("events.admin.statistics.funnel.bought"),
	})[key];

const percent = (part: number, whole: number) =>
	whole === 0 ? "–" : formatNumber(part / whole, { style: "percent" });

/**
 * From interest to purchase over time: three nested areas (interested, started a checkout,
 * bought), cumulative per day; the gaps between them are the lost prospects, summed up as a
 * funnel above the chart. Hovering a day marks it and shows its totals (plain SVG and CSS, no
 * script).
 */
export const SalesFunnelChart = component$<Props>(
	({ funnel, timeline, eventStart }) => {
		const n = timeline.length;
		const max = Math.max(1, funnel.interested);
		const x = (i: number) =>
			PAD.left + (n === 1 ? PLOT_W / 2 : (i / (n - 1)) * PLOT_W);
		const y = (v: number) => PAD.top + PLOT_H - (v / max) * PLOT_H;
		const line = (key: StepKey) =>
			timeline
				.map((d, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(d[key])}`)
				.join(" ");
		const area = (key: StepKey) =>
			`${line(key)} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`;
		const startIndex = timeline.findIndex(
			(d) => d.day === eventStart.slice(0, 10),
		);
		const lostBeforeCheckout = funnel.interested - funnel.checkout;
		const lostInCheckout = funnel.checkout - funnel.bought;
		const slot = n === 1 ? PLOT_W : PLOT_W / (n - 1);

		return (
			<section
				class="bg-white rounded-lg shadow-sm p-5 space-y-4"
				data-testid="event-stat-sales-funnel"
			>
				<div>
					<h2 class="text-sm font-semibold text-gray-700">
						{t("events.admin.statistics.funnel.title")}
					</h2>
					<p class="mt-1 text-xs text-gray-500">
						{t("events.admin.statistics.funnel.intro")}
					</p>
				</div>

				<ol class="grid gap-3 sm:grid-cols-3 text-sm">
					{STEPS.map((step, i) => {
						const value = funnel[step.key];
						const previous = i === 0 ? null : funnel[STEPS[i - 1].key];
						return (
							<li key={step.key} class="rounded-md border border-gray-100 p-3">
								<div class="flex items-center gap-2 text-gray-700">
									<span
										class="inline-block h-3 w-3 rounded-sm"
										style={{
											background: step.fill,
											outline: `1px solid ${step.line}`,
										}}
									/>
									{stepLabel(step.key)}
								</div>
								<div
									class="mt-1 text-2xl font-semibold tabular-nums text-gray-900"
									data-testid={`event-stat-funnel-${step.key}`}
								>
									{formatNumber(value)}
								</div>
								{previous !== null && (
									<div class="text-xs text-gray-500">
										{t("events.admin.statistics.funnel.ofPrevious", {
											percent: percent(value, previous),
										})}
									</div>
								)}
							</li>
						);
					})}
				</ol>

				<p class="text-sm text-gray-700" data-testid="event-stat-lost">
					{t("events.admin.statistics.funnel.lost", {
						count: funnel.interested - funnel.bought,
						percent: percent(
							funnel.interested - funnel.bought,
							funnel.interested,
						),
					})}{" "}
					<span class="text-gray-500">
						{t("events.admin.statistics.funnel.lostSplit", {
							noCheckout: formatNumber(lostBeforeCheckout),
							abandoned: formatNumber(lostInCheckout),
						})}
					</span>
				</p>

				<div class="relative">
					<svg
						viewBox={`0 0 ${W} ${H}`}
						class="w-full h-auto select-none"
						role="img"
						aria-label={t("events.admin.statistics.funnel.chartLabel", {
							from: formatDate(timeline[0].day),
							to: formatDate(timeline[n - 1].day),
						})}
					>
						{[0, 0.5, 1].map((f) => (
							<g key={f}>
								<line
									x1={PAD.left}
									x2={W - PAD.right}
									y1={y(max * f)}
									y2={y(max * f)}
									stroke="#e5e7eb"
									stroke-width={1}
								/>
								<text
									x={PAD.left - 6}
									y={y(max * f) + 4}
									text-anchor="end"
									class="fill-gray-500 text-[11px] tabular-nums"
								>
									{formatNumber(Math.round(max * f))}
								</text>
							</g>
						))}
						{STEPS.map((step) => (
							<path key={step.key} d={area(step.key)} fill={step.fill} />
						))}
						{STEPS.map((step) => (
							<path
								key={`${step.key}-line`}
								d={line(step.key)}
								fill="none"
								stroke={step.line}
								stroke-width={2}
								stroke-linejoin="round"
							/>
						))}
						{startIndex >= 0 && (
							<g>
								<line
									x1={x(startIndex)}
									x2={x(startIndex)}
									y1={PAD.top}
									y2={y(0)}
									stroke="#6b7280"
									stroke-width={1}
									stroke-dasharray="4 3"
								/>
								<text
									x={x(startIndex) - 4}
									y={PAD.top + 10}
									text-anchor="end"
									class="fill-gray-600 text-[11px]"
								>
									{t("events.admin.statistics.funnel.eventStarts")}
								</text>
							</g>
						)}
						<text
							x={x(0)}
							y={H - 8}
							text-anchor={n === 1 ? "middle" : "start"}
							class="fill-gray-500 text-[11px]"
						>
							{formatDate(timeline[0].day)}
						</text>
						{n > 1 && (
							<text
								x={x(n - 1)}
								y={H - 8}
								text-anchor="end"
								class="fill-gray-500 text-[11px]"
							>
								{formatDate(timeline[n - 1].day)}
							</text>
						)}
						{timeline.map((d, i) => (
							<g key={d.day} class="group">
								<title>
									{`${formatDate(d.day)}: ${STEPS.map((step) => `${stepLabel(step.key)} ${formatNumber(d[step.key])}`).join(", ")}`}
								</title>
								<rect
									x={x(i) - slot / 2}
									y={PAD.top}
									width={slot}
									height={PLOT_H}
									fill="transparent"
								/>
								<g class="opacity-0 group-hover:opacity-100 pointer-events-none">
									<line
										x1={x(i)}
										x2={x(i)}
										y1={PAD.top}
										y2={y(0)}
										stroke="#111827"
										stroke-width={1}
									/>
									{STEPS.map((step) => (
										<circle
											key={step.key}
											cx={x(i)}
											cy={y(d[step.key])}
											r={4}
											fill={step.line}
											stroke="#fff"
											stroke-width={2}
										/>
									))}
								</g>
							</g>
						))}
					</svg>
				</div>
			</section>
		);
	},
);
