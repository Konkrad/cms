import { component$ } from "@qwik.dev/core";
import {
	type DocumentHead,
	Form,
	routeAction$,
	routeLoader$,
	z,
	zod$,
} from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { requireNewsletterAdmin } from "~/core/newsletter/access";
import { newsletterService } from "~/core/newsletter/newsletter.service";
import { adminUrl } from "~/core/router/scope-path";
import { Button, FormActions, FormCard, Input, PageHeader } from "~/core/ui";

export const useNewNewsletter = routeLoader$(async (event) => {
	const { scope } = await requireNewsletterAdmin(event);
	return { base: `${adminUrl(scope.path)}/newsletter` };
});

/** Creates the draft and opens it in the builder. */
export const useCreateNewsletter = routeAction$(
	async (data, event) => {
		const { user, scope } = await requireNewsletterAdmin(event);
		const issue = await newsletterService.create({
			subject: data.subject,
			createdBy: user.id,
		});
		if (data.preheader)
			await newsletterService.update(issue.id, { preheader: data.preheader });
		throw event.redirect(303, `${adminUrl(scope.path)}/newsletter/${issue.id}`);
	},
	zod$({
		subject: z.string().trim().min(1).max(200),
		preheader: z.string().trim().max(200).optional(),
	}),
);

export default component$(() => {
	const ctx = useNewNewsletter();
	const create = useCreateNewsletter();
	return (
		<div>
			<PageHeader title={t("admin.newsletter.new")} />
			<FormCard>
				<Form action={create} class="space-y-5">
					<Input
						name="subject"
						label={t("admin.newsletter.subject")}
						required
						maxLength={200}
						error={create.value?.fieldErrors?.subject?.[0]}
					/>
					<Input
						name="preheader"
						label={t("admin.newsletter.preheader")}
						maxLength={200}
					/>
					<p class="text-sm text-gray-500">
						{t("admin.newsletter.preheaderHint")}
					</p>
					<FormActions cancelHref={ctx.value.base}>
						<Button type="submit" disabled={create.isRunning}>
							{t("admin.newsletter.create")}
						</Button>
					</FormActions>
				</Form>
			</FormCard>
		</div>
	);
});

export const head: DocumentHead = { title: t("admin.newsletter.new") };
