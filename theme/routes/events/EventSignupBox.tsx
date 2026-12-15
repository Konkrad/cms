import { $, component$, type Signal } from "@qwik.dev/core";
import { Form, Link } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button";
import type {
	ApplyToEventAction,
	EventViewData,
	UpdateParticipationAction,
} from "~/contracts/events";
import { formatDate, t } from "~/contracts/i18n";
import { FormRenderer } from "~/core/forms/FormRenderer";
import { ParticipationToggle } from "~theme/shared/ParticipationToggle/ParticipationToggle";

const PRIMARY =
	"block w-full px-6 py-3 bg-primary hover:bg-primary-light text-white text-center font-semibold text-sm transition-colors";
const NOTE = "w-full p-3 text-center text-sm";

/**
 * Sign-up of `external` events (a link to the organiser's site; members may say whether they
 * go) and `application` events (apply with the form; the state of the own application). The
 * server decides what the viewer may do; this only renders it.
 */
export const EventSignupBox = component$<{
	event: NonNullable<EventViewData>;
	updateParticipation: UpdateParticipationAction;
	applyToEvent: ApplyToEventAction;
	status: Signal<"yes" | "no" | "maybe" | null>;
	effectiveStatus: "yes" | "no" | "maybe" | null;
}>(({ event, updateParticipation, applyToEvent, status, effectiveStatus }) => {
	if (event.signupType === "external") {
		return (
			<div
				class="flex flex-col items-stretch gap-4"
				data-testid="event-external"
			>
				{event.externalUrl && (
					<a
						href={event.externalUrl}
						target="_blank"
						rel="noopener noreferrer"
						class={PRIMARY}
					>
						{t("theme.eventSignup.registerExternally")}
					</a>
				)}
				<p class="text-sm text-text-secondary">
					{t("theme.eventSignup.externalHint")}
				</p>
				{event.isLoggedIn && (
					<Form action={updateParticipation}>
						<ParticipationToggle
							currentStatus={effectiveStatus}
							disabled={updateParticipation.isRunning}
							onStatusChange={$((s: "yes" | "no" | "maybe") => {
								status.value = s;
							})}
						/>
					</Form>
				)}
			</div>
		);
	}

	const application = event.application;
	if (!event.isLoggedIn || !application) {
		return (
			<a href="/login" class={PRIMARY}>
				{t("theme.eventSignup.logInToApply")}
			</a>
		);
	}

	const closes = formatDate(application.closesAt, "dateTime");
	switch (application.state) {
		case "open": {
			const failed = applyToEvent.value?.failed ? applyToEvent.value : null;
			return (
				<Form
					action={applyToEvent}
					class="w-full space-y-4"
					data-testid="event-apply"
				>
					<p class="text-center text-text-secondary">
						{t("theme.eventSignup.applyIntro", { date: closes })}
					</p>
					{failed?.message && (
						<p class={`${NOTE} bg-error-bg text-error`} role="alert">
							{failed.message}
						</p>
					)}
					<FormRenderer
						questions={application.questions}
						errors={failed?.fieldErrors ?? null}
					/>
					<div class="flex justify-center">
						<Button type="submit" size="lg" disabled={applyToEvent.isRunning}>
							{t("theme.eventSignup.apply")}
						</Button>
					</div>
				</Form>
			);
		}
		case "in_review":
			return (
				<p
					class={`${NOTE} bg-info-bg border border-info-border text-primary`}
					data-testid="event-application-state"
				>
					{t("theme.eventSignup.inReview")}
				</p>
			);
		case "rejected":
			return (
				<p
					class={`${NOTE} bg-bg-muted text-text`}
					data-testid="event-application-state"
				>
					{t("theme.eventSignup.rejected")}
				</p>
			);
		case "accepted":
			return (
				<div
					class="flex flex-col items-stretch gap-4"
					data-testid="event-application-state"
				>
					<p
						class={`${NOTE} bg-success-bg border border-success-border text-success`}
					>
						{event.products.length > 0
							? t("theme.eventSignup.acceptedGetTicket")
							: t("theme.eventSignup.accepted")}
					</p>
					{event.products.length > 0 && !event.soldOut && (
						<Link href={event.checkoutUrl} class={PRIMARY}>
							{t("theme.eventSignup.getTicket")}
						</Link>
					)}
				</div>
			);
		default:
			return (
				<span class="block w-full px-6 py-3 bg-bg-muted text-text-muted text-center font-semibold text-sm cursor-not-allowed">
					{t("theme.eventSignup.closed")}
				</span>
			);
	}
});
