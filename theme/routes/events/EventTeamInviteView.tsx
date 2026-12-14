import { component$ } from "@qwik.dev/core";
import { Form } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button";
import type {
	AcceptTeamInviteAction,
	EventTeamInviteData,
} from "~/contracts/events";
import { formatDate, t } from "~/contracts/i18n";

const ROLE = {
	organiser: () => t("theme.teamInvite.organiser"),
	volunteer: () => t("theme.teamInvite.volunteer"),
	speaker: () => t("theme.teamInvite.speaker"),
	crew: () => t("theme.teamInvite.crew"),
};

/**
 * An emailed invitation to an event's team (`/events/team-invite/…`): what it is for and an
 * Accept button; logged in as another account, a hint to log out first.
 */
export const EventTeamInviteView = component$<{
	data: EventTeamInviteData;
	accept: AcceptTeamInviteAction;
	token: string;
}>(({ data, accept, token }) => {
	if (data.state === "invalid")
		return (
			<div
				class="max-w-xl mx-auto px-4 py-16 text-center"
				data-testid="team-invite"
			>
				<p class="text-text" data-testid="team-invite-message">
					{t("theme.teamInvite.invalid")}
				</p>
			</div>
		);
	return (
		<div
			class="max-w-xl mx-auto px-4 py-16 text-center"
			data-testid="team-invite"
		>
			<h1 class="text-2xl font-bold text-text-heading mb-2">{data.title}</h1>
			<p class="text-text-secondary mb-6">
				{formatDate(data.startDate, "weekdayDateTime")}
			</p>
			<p class="text-text mb-2" data-testid="team-invite-message">
				{t("theme.teamInvite.intro", { role: ROLE[data.role]() })}
			</p>
			{data.ticketType && (
				<p class="text-text mb-6">
					{t("theme.teamInvite.ticket", { ticketType: data.ticketType })}
				</p>
			)}
			{data.viewer === "otherAccount" ? (
				<p class="text-text mb-6" data-testid="team-invite-other-account">
					{t("theme.teamInvite.otherAccount")}
				</p>
			) : (
				<Form action={accept} class="mb-6">
					<input type="hidden" name="token" value={token} />
					{data.viewer === "guest" && (
						<p class="text-text-secondary text-sm mb-4">
							{t("theme.teamInvite.createsAccount")}
						</p>
					)}
					<Button type="submit" data-testid="team-invite-accept">
						{t("theme.teamInvite.accept")}
					</Button>
				</Form>
			)}
			{accept.value?.failed && (
				<p class="text-red-700 mb-6" role="alert">
					{accept.value.message}
				</p>
			)}
			<a href={data.url} class="text-primary hover:underline">
				{t("theme.teamInvite.toEvent")}
			</a>
		</div>
	);
});
