import { component$, useSignal } from "@qwik.dev/core";
import { Button, Input, t } from "~/core/ui";
import { normalizeChannel } from "../channel";
import type { ChannelFunnel } from "../services/statistics";

/** An example channel for the empty field. */
const EXAMPLE = "instagram";

const channelLabel = (row: ChannelFunnel) =>
	row.channel === null
		? t("events.admin.statistics.channelDirect")
		: row.channel === "*other"
			? t("events.admin.statistics.channelOther", {
					count: row.groups ?? 0,
				})
			: row.channel;

/**
 * The funnel per campaign channel (interested, started a checkout, bought), and a link
 * builder: the event's address with `?utm_source=<channel>`, so the codes stay consistent.
 */
export const ChannelFunnelSection = component$<{
	channels: ChannelFunnel[];
	eventUrl: string;
	/** Rows with fewer interested people show no numbers. */
	minGroup: number;
}>(({ channels, eventUrl, minGroup }) => {
	const count = (n: number | null) =>
		n === null ? t("events.admin.statistics.fewerThan", { min: minGroup }) : n;
	const name = useSignal("");
	const copied = useSignal(false);
	const channel = normalizeChannel(name.value);
	return (
		<section
			class="bg-white rounded-lg shadow-sm p-5 space-y-4"
			data-testid="event-stat-channels"
		>
			<div>
				<h2 class="text-sm font-semibold text-gray-700">
					{t("events.admin.statistics.channels")}
				</h2>
				<p class="mt-1 text-sm text-gray-600">
					{t("events.admin.statistics.channelsIntro")}
				</p>
			</div>
			{channels.length > 0 ? (
				<table class="w-full text-sm">
					<thead>
						<tr class="text-left text-gray-500">
							<th class="font-medium py-1">
								{t("events.admin.statistics.channel")}
							</th>
							<th class="font-medium py-1 text-right">
								{t("events.admin.statistics.funnel.interested")}
							</th>
							<th class="font-medium py-1 text-right">
								{t("events.admin.statistics.funnel.checkout")}
							</th>
							<th class="font-medium py-1 text-right">
								{t("events.admin.statistics.funnel.bought")}
							</th>
						</tr>
					</thead>
					<tbody>
						{channels.map((row) => (
							<tr
								key={row.channel ?? "-"}
								class="border-t border-gray-100"
								data-testid="channel-row"
							>
								<td class="py-1.5 text-gray-900">{channelLabel(row)}</td>
								<td class="py-1.5 text-right tabular-nums">
									{count(row.interested)}
								</td>
								<td class="py-1.5 text-right tabular-nums">
									{count(row.checkout)}
								</td>
								<td class="py-1.5 text-right tabular-nums">
									{count(row.bought)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			) : (
				<p class="text-sm text-gray-500">
					{t("events.admin.statistics.noChannelsYet")}
				</p>
			)}
			<div class="flex flex-wrap items-end gap-2">
				<div class="w-56">
					<Input
						id="channel-name"
						label={t("events.admin.statistics.linkForChannel")}
						autocomplete="off"
						value={name.value}
						placeholder={EXAMPLE}
						onInput$={(_, el) => {
							name.value = el.value;
							copied.value = false;
						}}
					/>
				</div>
				<Button
					type="button"
					variant="secondary"
					disabled={!channel}
					data-testid="copy-channel-link"
					onClick$={async () => {
						if (!channel) return;
						const url = new URL(eventUrl, window.location.origin);
						url.searchParams.set("utm_source", channel);
						await navigator.clipboard.writeText(url.toString());
						copied.value = true;
					}}
				>
					{copied.value
						? t("events.admin.statistics.linkCopied")
						: t("events.admin.statistics.copyLink")}
				</Button>
			</div>
			{channel && (
				<p class="text-xs text-gray-500 break-all" data-testid="channel-link">
					{`${eventUrl}?utm_source=${channel}`}
				</p>
			)}
		</section>
	);
});
