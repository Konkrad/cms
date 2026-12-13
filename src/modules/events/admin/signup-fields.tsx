import { component$, type QRL, useSignal } from "@qwik.dev/core";
import { z } from "@qwik.dev/router";
import { Input, Select, t } from "~/core/ui";
import type { SignupType } from "../schema/events";

/**
 * The one "How people sign up" choice: here with RSVP, here with tickets, by applying, or on the
 * organiser's site. RSVP and tickets are both the "here" sign-up; an event has tickets as soon as
 * it has a ticket group, so the choice decides whether groups are kept or offered.
 */
export const SIGNUP_CHOICES = [
	"rsvp",
	"tickets",
	"application",
	"external",
] as const;
export type SignupChoice = (typeof SIGNUP_CHOICES)[number];

/** The choice to show for a stored event. */
export function signupChoiceOf(
	signupType: SignupType,
	hasTickets: boolean,
): SignupChoice {
	if (signupType === "standard") return hasTickets ? "tickets" : "rsvp";
	return signupType;
}

/** The sign-up fields of the event form (create and edit). */
export const signupFieldsSchema = {
	signupType: z.enum(SIGNUP_CHOICES).default("rsvp"),
	applicationFormId: z.string().max(100).optional(),
	externalUrl: z.string().max(2000).optional(),
	applicationDeadline: z.string().optional(),
};

/**
 * The sign-up columns from the form, or an error: an external event needs a web address
 * (http or https, never another scheme); the deadline only counts for application events.
 */
export function signupColumns(data: {
	signupType: SignupChoice | SignupType;
	externalUrl?: string;
	applicationDeadline?: string;
	applicationFormId?: string;
}):
	| {
			signupType: SignupType;
			externalUrl: string | null;
			applicationDeadline: string | null;
			applicationFormId: string | null;
	  }
	| { error: string } {
	let externalUrl: string | null = null;
	if (data.signupType === "external") {
		try {
			const url = new URL(data.externalUrl ?? "");
			if (url.protocol !== "https:" && url.protocol !== "http:") throw url;
			externalUrl = url.href;
		} catch {
			return { error: t("events.admin.signup.externalUrlRequired") };
		}
	}
	const deadline =
		data.signupType === "application" && data.applicationDeadline
			? new Date(data.applicationDeadline)
			: null;
	if (deadline && Number.isNaN(deadline.getTime()))
		return { error: t("events.admin.signup.invalidDeadline") };
	return {
		signupType:
			data.signupType === "rsvp" || data.signupType === "tickets"
				? "standard"
				: data.signupType,
		externalUrl,
		applicationDeadline: deadline?.toISOString() ?? null,
		// Checked against the scope's forms by `checkApplicationForm` (applications.ts); empty: the scope's default.
		applicationFormId:
			(data.signupType === "application" && data.applicationFormId) || null,
	};
}

/**
 * How people sign up, one choice: RSVP, tickets, by applying (with its form and deadline) or the
 * organiser's site (with its address). `onChange$` tells the page, which shows or hides the
 * tickets below.
 */
export const SignupFields = component$<{
	choice?: SignupChoice;
	externalUrl?: string | null;
	applicationDeadline?: string | null;
	applicationFormId?: string | null;
	/** Places were sold or handed out: RSVP can no longer be picked. */
	rsvpLocked?: boolean;
	/** The scope's "Event application" forms and its default (from the page's loader). */
	applicationForms: {
		active: { id: string; title: string } | null;
		forms: Array<{ id: string; title: string }>;
	};
	onChange$?: QRL<(choice: SignupChoice) => void>;
}>((props) => {
	const choice = useSignal<SignupChoice>(props.choice ?? "rsvp");
	const options: Array<[SignupChoice, string]> = [
		["rsvp", t("events.admin.signup.rsvp")],
		["tickets", t("events.admin.signup.tickets")],
		["application", t("events.admin.signup.application")],
		["external", t("events.admin.signup.external")],
	];
	return (
		<div class="space-y-4" data-testid="event-signup-fields">
			<div class="space-y-1">
				<Select
					name="signupType"
					label={t("events.admin.signup.label")}
					value={choice.value}
					onChange$={(e) => {
						choice.value = (e.target as HTMLSelectElement)
							.value as SignupChoice;
						props.onChange$?.(choice.value);
					}}
				>
					{/* `selected` on the option: a select's value alone is not rendered on the server. */}
					{options.map(([value, label]) => (
						<option
							key={value}
							value={value}
							selected={choice.value === value}
							disabled={value === "rsvp" && props.rsvpLocked}
						>
							{label}
						</option>
					))}
				</Select>
				<p class="text-xs text-gray-500">
					{choice.value === "rsvp"
						? t("events.admin.signup.rsvpHint")
						: choice.value === "tickets"
							? t("events.admin.signup.ticketsHint")
							: choice.value === "application"
								? t("events.admin.signup.applicationTicketsHint")
								: t("events.admin.signup.externalHint")}
				</p>
				{props.rsvpLocked && (
					<p class="text-xs text-gray-500">
						{t("events.admin.signup.rsvpNotWhileSold")}
					</p>
				)}
			</div>
			{choice.value === "external" && (
				<Input
					name="externalUrl"
					type="url"
					label={t("events.admin.signup.externalUrl")}
					value={props.externalUrl ?? ""}
					required
				/>
			)}
			{choice.value === "application" && (
				<div class="space-y-1">
					<Select
						name="applicationFormId"
						label={t("events.admin.signup.form")}
						value={props.applicationFormId ?? ""}
					>
						<option value="" selected={!props.applicationFormId}>
							{props.applicationForms.active
								? t("events.admin.signup.formDefault", {
										title: props.applicationForms.active.title,
									})
								: t("events.admin.signup.formNone")}
						</option>
						{props.applicationForms.forms.map((f) => (
							<option
								key={f.id}
								value={f.id}
								selected={f.id === props.applicationFormId}
							>
								{f.title}
							</option>
						))}
					</Select>
					<Input
						name="applicationDeadline"
						type="datetime-local"
						label={t("events.admin.signup.deadline")}
						value={props.applicationDeadline?.slice(0, 16) ?? ""}
					/>
					<p class="text-xs text-gray-500">
						{t("events.admin.signup.applicationHint")}
					</p>
				</div>
			)}
		</div>
	);
});
