import { $, component$, useTask$ } from "@qwik.dev/core";
import { routeAction$, zod$ } from "@qwik.dev/router";
import { allowedVisibilities, requireModuleAdmin, reviews } from "~/core";
import {
	Alert,
	Button,
	FormActions,
	FormCard,
	FormSection,
	PageHeader,
	t,
} from "~/core/ui";
import { checkApplicationForm } from "../applications";
import { eventsService } from "../services/events";
import {
	EventFields,
	eventFieldColumns,
	eventFieldsSchema,
	useUploadThenSubmit,
} from "./event-fields";
import type { NewEventContext } from "./new-data";
import {
	SignupFields,
	signupColumns,
	signupFieldsSchema,
} from "./signup-fields";

export const useCreateEvent = routeAction$(
	async (data, event) => {
		const { user, scope, adminBase } = await requireModuleAdmin(event, {
			module: "events",
		});

		if (!(await allowedVisibilities(user, scope.id)).includes(data.visibility))
			return {
				success: false,
				error: t("events.admin.new.youCannotPublishWithThis"),
			};
		const columns = eventFieldColumns(data);
		if ("error" in columns) return { success: false, error: columns.error };
		const signup = signupColumns(data);
		if ("error" in signup) return { success: false, error: signup.error };
		const formProblem = await checkApplicationForm(
			scope.id,
			signup.applicationFormId,
		);
		if (formProblem) return { success: false, error: formProblem };

		// A draft first: a chapter's public event is published once its proposal is approved
		// (spec 5.2); core decides whether that review is needed.
		const created = await eventsService.create({
			...columns,
			...signup,
			scopeId: scope.id,
			userId: user.id,
			status: "draft",
		});
		if (
			await reviews.isRequired(
				{ userId: user.id },
				`events:event:${created.id}`,
			)
		)
			throw event.redirect(303, `${adminBase}/events/${created.id}/overview`);
		await eventsService.setStatus(created.id, "published");

		// Tickets: on to the Sign-up tab to add the first ticket group.
		throw event.redirect(
			303,
			data.signupType === "tickets"
				? `${adminBase}/events/${created.id}/signup?choice=tickets`
				: `${adminBase}/events`,
		);
	},
	zod$({ ...eventFieldsSchema, ...signupFieldsSchema }),
);

type Props = { groupContext: NewEventContext };

export const AdminEventNew = component$<Props>(({ groupContext }) => {
	const create = useCreateEvent();
	const form = useUploadThenSubmit($((data: FormData) => create.submit(data)));

	// A refusal: show it and let the person try again.
	useTask$(async ({ track }) => {
		const result = track(() => create.value);
		if (result && !result.success) await form.reset$();
	});

	return (
		<div>
			<PageHeader title={t("events.admin.new.createNewEvent")} />
			<FormCard>
				<form
					ref={form.formRef}
					preventdefault:submit
					onSubmit$={form.onSubmit$}
					class="space-y-6"
				>
					{create.value && !create.value.success && (
						<Alert variant="error">
							{create.value.error ??
								Object.values(create.value.fieldErrors ?? {})
									.flat()
									.join(" ")}
						</Alert>
					)}
					<EventFields
						visibilities={groupContext.visibilities}
						triggerUpload={form.triggerUpload}
						onImageSettled$={form.onSettled$}
					>
						<FormSection title={t("events.admin.frame.signup")}>
							<SignupFields applicationForms={groupContext.applicationForms} />
						</FormSection>
					</EventFields>
					<FormActions cancelHref={`${groupContext.adminBase}/events`}>
						<Button type="submit" disabled={form.busy.value}>
							{form.busy.value
								? t("events.admin.new.creating")
								: t("events.admin.new.createEvent")}
						</Button>
					</FormActions>
				</form>
			</FormCard>
		</div>
	);
});
