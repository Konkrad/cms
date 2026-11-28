import { component$, useSignal } from "@qwik.dev/core";
import { z } from "@qwik.dev/router";
import { Input, Select, t } from "~/core/ui";
import { SIGNUP_TYPES, type SignupType } from "../schema/events";

/** The sign-up fields of the event form (create and edit). */
export const signupFieldsSchema = {
	signupType: z.enum(SIGNUP_TYPES).default("standard"),
	applicationFormId: z.string().max(100).optional(),
	externalUrl: z.string().max(2000).optional(),
	applicationDeadline: z.string().optional(),
};

/**
 * The sign-up columns from the form, or an error: an external event needs a web address
 * (http or https, never another scheme); the deadline only counts for application events.
 */
export function signupColumns(data: {
	signupType: SignupType;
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
		signupType: data.signupType,
		externalUrl,
		applicationDeadline: deadline?.toISOString() ?? null,
		// Checked against the scope's forms by `checkApplicationForm` (applications.ts); empty: the scope's default.
		applicationFormId:
			(data.signupType === "application" && data.applicationFormId) || null,
	};
}

/** How people sign up: as before (RSVP or tickets), on an external site, or by applying. */
export const SignupFields = component$<{
	signupType?: SignupType;
	externalUrl?: string | null;
	applicationDeadline?: string | null;
	applicationFormId?: string | null;
	/** The scope's "Event application" forms and its default (from the page's loader). */
	applicationForms: {
		active: { id: string; title: string } | null;
		forms: Array<{ id: string; title: string }>;
	};
}>((props) => {
	const type = useSignal<SignupType>(props.signupType ?? "standard");
	return (
		<div class="space-y-4" data-testid="event-signup-fields">
			<Select
				name="signupType"
				label={t("events.admin.signup.label")}
				value={type.value}
				onChange$={(e) => {
					type.value = (e.target as HTMLSelectElement).value as SignupType;
				}}
			>
				{/* `selected` on the option: a select's value alone is not rendered on the server. */}
				<option value="standard" selected={type.value === "standard"}>
					{t("events.admin.signup.standard")}
				</option>
				<option value="external" selected={type.value === "external"}>
					{t("events.admin.signup.external")}
				</option>
				<option value="application" selected={type.value === "application"}>
					{t("events.admin.signup.application")}
				</option>
			</Select>
			{type.value === "external" && (
				<Input
					name="externalUrl"
					type="url"
					label={t("events.admin.signup.externalUrl")}
					value={props.externalUrl ?? ""}
					required
				/>
			)}
			{type.value === "application" && (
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
