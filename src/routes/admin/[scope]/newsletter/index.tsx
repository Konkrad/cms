import { component$ } from "@qwik.dev/core";
import {
	type DocumentHead,
	Form,
	routeAction$,
	routeLoader$,
	z,
	zod$,
} from "@qwik.dev/router";
import { formatDate, t } from "~/core/i18n";
import { requireNewsletterAdmin } from "~/core/newsletter/access";
import {
	newsletterStatusBadge,
	newsletterStatusLabel,
} from "~/core/newsletter/labels";
import {
	isEditable,
	NewsletterStateError,
	newsletterService,
} from "~/core/newsletter/newsletter.service";
import { adminUrl } from "~/core/router/scope-path";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import {
	AdminTable,
	Alert,
	Badge,
	Button,
	ConfirmButton,
	PageHeader,
	ROW_MENU_DANGER,
	ROW_MENU_ITEM,
	RowMenu,
} from "~/core/ui";

export const useNewsletterList = routeLoader$(async (event) => {
	const { scope } = await requireNewsletterAdmin(event);
	const [issues, subscribers, enabled] = await Promise.all([
		newsletterService.list(),
		newsletterService.subscriberCount(),
		newsletterService.enabled(),
	]);
	return assertNoPrivateFields({
		base: `${adminUrl(scope.path)}/newsletter`,
		subscribers,
		enabled,
		issues: issues.map((i) => ({
			id: i.id,
			subject: i.subject,
			status: i.status,
			error: i.status === "failed" ? i.error : null,
			editable: isEditable(i),
			updatedAt: i.updatedAt,
			sentAt: i.sentAt,
		})),
	});
});

/** A copy of an issue as a new draft; opens it. */
export const useDuplicateNewsletter = routeAction$(
	async (data, event) => {
		const { user, scope } = await requireNewsletterAdmin(event);
		const copy = await newsletterService.duplicate(data.id, user.id);
		throw event.redirect(303, `${adminUrl(scope.path)}/newsletter/${copy.id}`);
	},
	zod$({ id: z.string().min(1) }),
);

export const useDeleteNewsletter = routeAction$(
	async (data, event) => {
		await requireNewsletterAdmin(event);
		try {
			await newsletterService.remove(data.id);
		} catch (error) {
			if (error instanceof NewsletterStateError)
				return event.fail(400, { message: t("admin.newsletter.alreadySent") });
			throw error;
		}
		return { success: true };
	},
	zod$({ id: z.string().min(1) }),
);

/** The organisation's newsletter issues: drafts, sending and sent. */
export default component$(() => {
	const data = useNewsletterList();
	const duplicate = useDuplicateNewsletter();
	const remove = useDeleteNewsletter();
	const { base } = data.value;
	return (
		<div>
			<PageHeader
				title={t("admin.newsletter.title")}
				intro={t("admin.newsletter.intro", {
					count: data.value.subscribers,
				})}
			>
				<div q:slot="actions">
					<Button href={`${base}/new`}>{t("admin.newsletter.new")}</Button>
				</div>
			</PageHeader>
			{!data.value.enabled && (
				<Alert variant="warning" class="mb-5">
					{t("admin.newsletter.notConfigured")}
				</Alert>
			)}
			{remove.value?.failed && (
				<Alert variant="error" class="mb-5">
					{remove.value.message}
				</Alert>
			)}
			<AdminTable
				testId="newsletter-issues"
				columns={[
					{ label: t("admin.newsletter.subject") },
					{ label: t("admin.newsletter.statusLabel") },
					{ label: t("admin.newsletter.date") },
					{ label: t("admin.newsletter.actions"), srOnly: true },
				]}
				empty={
					data.value.issues.length === 0
						? t("admin.newsletter.empty")
						: undefined
				}
			>
				<tbody>
					{data.value.issues.map((issue) => (
						<tr key={issue.id} data-issue-id={issue.id}>
							<td>
								<a
									href={`${base}/${issue.id}`}
									class="font-medium text-gray-900 hover:underline"
								>
									{issue.subject}
								</a>
								{issue.error && (
									<p class="mt-1 text-xs text-red-700">{issue.error}</p>
								)}
							</td>
							<td>
								<Badge variant={newsletterStatusBadge[issue.status]}>
									{newsletterStatusLabel(issue.status)}
								</Badge>
							</td>
							<td class="text-sm text-gray-500">
								{formatDate(issue.sentAt ?? issue.updatedAt)}
							</td>
							<td class="text-right">
								<RowMenu name={issue.subject}>
									<Form action={duplicate}>
										<input type="hidden" name="id" value={issue.id} />
										<button type="submit" class={ROW_MENU_ITEM}>
											{t("admin.newsletter.duplicate")}
										</button>
									</Form>
									{issue.editable && (
										<Form action={remove}>
											<input type="hidden" name="id" value={issue.id} />
											<ConfirmButton
												question={t("admin.newsletter.confirmDelete", {
													subject: issue.subject,
												})}
												label={t("admin.newsletter.delete")}
												class={ROW_MENU_DANGER}
											>
												{t("admin.newsletter.delete")}
											</ConfirmButton>
										</Form>
									)}
								</RowMenu>
							</td>
						</tr>
					))}
				</tbody>
			</AdminTable>
		</div>
	);
});

export const head: DocumentHead = { title: t("admin.newsletter.title") };
