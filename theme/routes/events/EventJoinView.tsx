import { component$ } from "@qwik.dev/core";
import type { EventJoinData } from "~/contracts/events";
import { formatDate, t } from "~/contracts/i18n";

/**
 * The personal join page when it does not lead to the meeting straight away (`/events/join/…`):
 * too early, over, no longer signed up, no meeting, or an unknown link.
 */
export const EventJoinView = component$<{ data: EventJoinData }>(({ data }) => {
	const message =
		data.state === "invalid"
			? t("theme.eventJoin.invalid")
			: data.state === "notOpen"
				? t("theme.eventJoin.notOpen", {
						time: formatDate(data.opensAt, "dateTime"),
					})
				: data.state === "ended"
					? t("theme.eventJoin.ended")
					: data.state === "notSignedUp"
						? t("theme.eventJoin.notSignedUp")
						: t("theme.eventJoin.noMeeting");
	return (
		<div
			class="max-w-xl mx-auto px-4 py-16 text-center"
			data-testid="event-join"
		>
			{data.state !== "invalid" && (
				<h1 class="text-2xl font-bold text-text-heading mb-2">{data.title}</h1>
			)}
			{data.state !== "invalid" && (
				<p class="text-text-secondary mb-6">
					{formatDate(data.startDate, "weekdayDateTime")}
				</p>
			)}
			<p class="text-text mb-6" data-testid="event-join-message">
				{message}
			</p>
			{data.state !== "invalid" && (
				<a href={data.url} class="text-primary hover:underline">
					{t("theme.eventJoin.toEvent")}
				</a>
			)}
		</div>
	);
});
