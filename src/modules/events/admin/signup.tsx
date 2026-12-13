import { $, component$, useSignal } from "@qwik.dev/core";
import { Form, routeAction$, z, zod$ } from "@qwik.dev/router";
import {
	Alert,
	Button,
	ConfirmButton,
	FormActions,
	FormCard,
	t,
} from "~/core/ui";
import { checkApplicationForm } from "../applications";
import { eventsService } from "../services/events";
import { inventoryGroupsService } from "../services/inventory-groups";
import { requireAdminEvent } from "./event-guards";
import { AdminEventProducts } from "./products";
import type { AdminEventSignupData } from "./signup-data";
import {
	type SignupChoice,
	SignupFields,
	signupColumns,
	signupFieldsSchema,
} from "./signup-fields";

/**
 * Saves how people sign up for the event in the URL (the id in the body is not trusted).
 * RSVP on an event with ticket groups removes them (the page asked first), refused once a
 * place was sold or handed out.
 */
export const useSaveSignup = routeAction$(
	async (data, requestEvent) => {
		const { event } = await requireAdminEvent(requestEvent);
		const signup = signupColumns(data);
		if ("error" in signup)
			return requestEvent.fail(400, { error: signup.error });
		const formProblem = await checkApplicationForm(
			event.scopeId,
			signup.applicationFormId,
		);
		if (formProblem) return requestEvent.fail(400, { error: formProblem });
		if (data.signupType === "rsvp") {
			// Only after the person confirmed removing the tickets (the page asks first).
			const groups = await inventoryGroupsService.getByEventId(event.id);
			if (groups.length > 0 && data.removeTickets !== "yes")
				return requestEvent.fail(409, {
					error: t("events.admin.signup.rsvpConfirmFirst"),
				});
			if (!(await inventoryGroupsService.removeAllUnsold(event.id)))
				return requestEvent.fail(409, {
					error: t("events.admin.signup.rsvpNotWhileSold"),
				});
		}
		await eventsService.update(event.id, signup);
		return { success: true };
	},
	zod$({ ...signupFieldsSchema, removeTickets: z.string().optional() }),
);

/**
 * An event's Sign-up tab: one place for "how do people get in?". One choice (RSVP, tickets, by
 * applying, the organiser's site), then what goes with it: the ticket groups and their products
 * for tickets (optional when applying: accepted people then get a ticket), a line for RSVP and
 * the organiser's site.
 */
export const AdminEventSignup = component$<{ data: AdminEventSignupData }>(
	({ data }) => {
		const save = useSaveSignup();
		const choice = useSignal<SignupChoice>(data.choice);
		// RSVP would remove the event's ticket groups: Save asks first.
		const removesTickets = choice.value === "rsvp" && data.hasTickets;
		return (
			<div class="space-y-10">
				<FormCard>
					<Form action={save} class="space-y-5" data-testid="event-signup-form">
						{save.value?.failed && (
							<Alert variant="error">
								{save.value.error ??
									Object.values(save.value.fieldErrors ?? {})
										.flat()
										.join(" ")}
							</Alert>
						)}
						{save.value?.success && (
							<Alert variant="success">{t("events.admin.signup.saved")}</Alert>
						)}
						<SignupFields
							choice={data.choice}
							externalUrl={data.signup.externalUrl}
							applicationDeadline={data.signup.applicationDeadline}
							applicationFormId={data.signup.applicationFormId}
							applicationForms={data.applicationForms}
							rsvpLocked={data.anyTaken}
							onChange$={$((value: SignupChoice) => {
								choice.value = value;
							})}
						/>
						{removesTickets && (
							<input type="hidden" name="removeTickets" value="yes" />
						)}
						{removesTickets && (
							<p class="text-sm text-gray-700">
								{t("events.admin.signup.rsvpRemovesGroups", {
									count: data.tickets.groups.length,
								})}
							</p>
						)}
						<FormActions>
							{removesTickets ? (
								<ConfirmButton
									question={t("events.admin.signup.rsvpConfirm")}
									label={t("events.admin.signup.rsvpSwitch")}
									variant="primary"
									data-testid="save-signup"
								>
									{t("events.admin.signup.save")}
								</ConfirmButton>
							) : (
								<Button
									type="submit"
									disabled={save.isRunning}
									data-testid="save-signup"
								>
									{t("events.admin.signup.save")}
								</Button>
							)}
						</FormActions>
					</Form>
				</FormCard>

				{choice.value === "tickets" || choice.value === "application" ? (
					<AdminEventProducts data={data.tickets} />
				) : (
					<p class="text-sm text-gray-500" data-testid="signup-no-tickets">
						{choice.value === "rsvp"
							? t("events.admin.signup.rsvpExplained")
							: t("events.admin.signup.externalNoTickets")}
					</p>
				)}
			</div>
		);
	},
);
