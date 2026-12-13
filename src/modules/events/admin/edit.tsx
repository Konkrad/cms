import { $, component$, useTask$ } from "@qwik.dev/core";
import { routeAction$, z, zod$ } from "@qwik.dev/router";
import { allowedVisibilities, reviews } from "~/core";
import { Alert, Button, FormActions, FormCard, t } from "~/core/ui";
import { eventsService } from "../services/events";
import type { AdminEventEditData } from "./edit-data";
import {
	EventFields,
	eventFieldColumns,
	eventFieldsSchema,
	useUploadThenSubmit,
} from "./event-fields";
import { requireAdminEvent } from "./event-guards";
import type { NewEventContext } from "./new-data";

export const useEditEvent = routeAction$(
	async (data, event) => {
		// Scope check on the event in the URL; the id in the form body is not trusted.
		const groupContext = await requireAdminEvent(event);
		const eventId = event.params.id;
		const before = groupContext.event;
		const allowed = await allowedVisibilities(
			groupContext.user,
			groupContext.scope.id,
		);
		// Keeping the current visibility is always allowed (an approved public event stays public).
		if (
			data.visibility !== before.visibility &&
			!allowed.includes(data.visibility)
		)
			return {
				success: false,
				error: t("events.admin.edit.youCannotPublishWithThis"),
			};
		const columns = eventFieldColumns(data);
		if ("error" in columns) return { success: false, error: columns.error };

		await eventsService.update(eventId, columns);

		// A published event made public that was never approved goes through review like a
		// new one (spec 5.2): back to draft, then its proposal on the Review tab.
		if (
			before.status === "published" &&
			before.visibility !== "public" &&
			data.visibility === "public" &&
			(await reviews.isRequired(
				{ userId: groupContext.user.id },
				`events:event:${eventId}`,
			))
		) {
			await eventsService.setStatus(eventId, "draft");
			throw event.redirect(
				303,
				`${groupContext.adminBase}/events/${eventId}/overview`,
			);
		}

		throw event.redirect(303, `${groupContext.adminBase}/events`);
	},
	zod$({ id: z.string(), ...eventFieldsSchema }),
);

type Props = { groupContext: NewEventContext; eventData: AdminEventEditData };

export const AdminEventEdit = component$<Props>(
	({ groupContext, eventData }) => {
		const save = useEditEvent();
		const form = useUploadThenSubmit($((data: FormData) => save.submit(data)));

		// A refusal: show it and let the person try again.
		useTask$(async ({ track }) => {
			const result = track(() => save.value);
			if (result && !result.success) await form.reset$();
		});

		return (
			<FormCard>
				<form
					ref={form.formRef}
					preventdefault:submit
					onSubmit$={form.onSubmit$}
					class="space-y-6"
				>
					{save.value && !save.value.success && (
						<Alert variant="error">
							{save.value.error ??
								Object.values(save.value.fieldErrors ?? {})
									.flat()
									.join(" ")}
						</Alert>
					)}
					<input type="hidden" name="id" value={eventData.id} />
					<EventFields
						values={eventData}
						visibilities={groupContext.visibilities}
						triggerUpload={form.triggerUpload}
						onImageSettled$={form.onSettled$}
					/>
					<FormActions cancelHref={`${groupContext.adminBase}/events`}>
						<Button type="submit" disabled={form.busy.value}>
							{form.busy.value
								? t("events.admin.edit.savingChanges")
								: t("events.admin.edit.updateEvent")}
						</Button>
					</FormActions>
				</form>
			</FormCard>
		);
	},
);
