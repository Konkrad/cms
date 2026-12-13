import { component$ } from "@qwik.dev/core";
import { routeAction$, routeLoader$, zod$ } from "@qwik.dev/router";
import type { ContentFormResult } from "~/core/admin/ContentForms/form-result";
import { NoteForm } from "~/core/admin/ContentForms/NoteForm";
import { FormCard, PageHeader } from "~/core/admin/Frame/Frame";
import { noteFormSchema, subjectFromField } from "~/core/content/content-form";
import { ContentInputError } from "~/core/content/content-items";
import { notesService } from "~/core/content/notes.service";
import { t } from "~/core/i18n";
import { adminUrl } from "~/core/router/scope-path";
import {
	ADMIN_ACCESS,
	allowedVisibilities,
	requireScopeRole,
} from "~/core/scopes/access";

export const useNoteContext = routeLoader$(async (event) => {
	const { user, scope } = await requireScopeRole(event, ADMIN_ACCESS);
	return {
		base: adminUrl(scope.path),
		visibilities: await allowedVisibilities(user, scope.id),
	};
});

/** A note in the admin URL's scope; the service checks visibility, subject and length. */
export const useCreateNote = routeAction$(
	async (data, event): Promise<ContentFormResult> => {
		const { user, scope } = await requireScopeRole(event, ADMIN_ACCESS);
		try {
			await notesService.create({
				scopeId: scope.id,
				body: data.body,
				visibility: data.visibility,
				authorId: user.id,
				...subjectFromField(data.subject),
			});
		} catch (error) {
			if (error instanceof ContentInputError)
				return { success: false, error: error.message };
			throw error;
		}
		throw event.redirect(303, adminUrl(scope.path, "/notes"));
	},
	zod$(noteFormSchema),
);

export default component$(() => {
	const ctx = useNoteContext();
	const createNote = useCreateNote();
	return (
		<div>
			<PageHeader title={t("admin.notes.newNote")} />
			<FormCard>
				<NoteForm
					action={createNote}
					visibilities={ctx.value.visibilities}
					subjectPicker
					submitLabel={t("admin.notes.publishNote")}
					cancelHref={`${ctx.value.base}/notes`}
				/>
			</FormCard>
		</div>
	);
});
