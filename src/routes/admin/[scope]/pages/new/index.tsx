import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, routeLoader$, z, zod$ } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button";
import { Card } from "~/components/ui/Card";
import { Input } from "~/components/ui/Input";
import { Select } from "~/components/ui/Select";
import { VisibilitySelector } from "~/core/admin/VisibilitySelector";
import { menuItemsService } from "~/core/content/menu-items.service";
import {
	PageError,
	pagesService,
	slugFromPath,
} from "~/core/content/pages.service";
import { t } from "~/core/i18n";
import { itemRef, refHref } from "~/core/refs/refs";
import { allModules } from "~/core/registry/manifests";
import { adminUrl, scopeUrl } from "~/core/router/scope-path";
import {
	ADMIN_ACCESS,
	allowedVisibilities,
	requireScopeRole,
} from "~/core/scopes/access";
import { VISIBILITIES } from "~/core/scopes/visibility";

/** Pages belong to the URL's scope; its managers create them. */
export const usePageScope = routeLoader$(async (event) => {
	const { user, scope } = await requireScopeRole(event, ADMIN_ACCESS);
	// Pages belong to the organisation only (no chapter pages, 2026-12).
	if (scope.parentId !== null) throw event.error(404, "Not found");
	return {
		isRoot: scope.parentId === null,
		scopeUrl: scopeUrl(scope.path),
		visibilities: await allowedVisibilities(user, scope.id),
	};
});

export const useCreatePage = routeAction$(
	async (data, event) => {
		const { user, scope } = await requireScopeRole(event, ADMIN_ACCESS);
		// Pages belong to the organisation only (no chapter pages, 2026-12).
		if (scope.parentId !== null) throw event.error(404, "Not found");
		const isRoot = scope.parentId === null;
		const slug = slugFromPath(data.url);
		if (!(await allowedVisibilities(user, scope.id)).includes(data.visibility))
			return { success: false, error: t("admin.pages.visibilityNotAllowed") };

		try {
			const page = await pagesService.create(
				{
					scopeId: scope.id,
					slug,
					title: data.title,
					status: data.status,
					visibility: data.visibility,
				},
				allModules,
			);

			if (isRoot) {
				const menuName = data.menuName;
				const existing = await menuItemsService.getAll(menuName, {
					includeHidden: true,
				});
				const maxPosition = existing.reduce(
					(max, item) => Math.max(max, item.position),
					-1,
				);
				// The menu links to the page by reference: renaming it or moving it changes nothing.
				await menuItemsService.create({
					menuName,
					title: data.title,
					url: refHref(itemRef("core", "page", page.id)),
					pageId: page.id,
					parentId: null,
					position: maxPosition + 1,
					status: "hidden",
					icon: null,
					target: "_self",
				});
			}

			throw event.redirect(
				303,
				adminUrl(scope.path, `/pages/${page.id}/builder`),
			);
		} catch (err: any) {
			if (err?.status === 303) throw err;
			if (err instanceof PageError)
				return { success: false, error: err.message };
			throw err;
		}
	},
	zod$({
		title: z.string().min(1, t("admin.pages.titleRequired")),
		url: z.string().min(1, "URL is required"),
		menuName: z.enum(["main", "footer"]).default("main"),
		status: z.enum(["draft", "published"]).default("draft"),
		visibility: z.enum(VISIBILITIES).default("public"),
	}),
);

export default component$(() => {
	const action = useCreatePage();
	const scope = usePageScope();

	return (
		<div>
			<h1 class="text-3xl font-bold text-gray-900 mb-8">
				{t("admin.pages.new.createNewPage")}
			</h1>

			{action.value?.error && (
				<div class="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-sm">
					{action.value.error}
				</div>
			)}

			<Card>
				<Form action={action} class="space-y-6">
					<Input
						name="title"
						label={t("admin.pages.new.pageTitle")}
						required
						value={action.formData?.get("title")}
						error={action.value?.fieldErrors?.title?.[0]}
						placeholder={t("admin.pages.new.aboutUs")}
					/>

					<div>
						<Input
							name="url"
							label={t("admin.pages.new.url")}
							required
							value={action.formData?.get("url")}
							error={action.value?.fieldErrors?.url?.[0]}
							placeholder={t("admin.pages.new.aboutUs2")}
						/>
						<p class="mt-1 text-sm text-gray-500">
							{t("admin.pages.new.oneUrlSegmentServedUnder", {
								value: scope.value.scopeUrl.replace(/\/$/, ""),
							})}
						</p>
					</div>

					{scope.value.isRoot && (
						<Select
							name="menuName"
							label={t("admin.pages.new.menu")}
							value={(action.formData?.get("menuName") as string) || "main"}
							error={action.value?.fieldErrors?.menuName?.[0]}
						>
							<option value="main">{t("admin.pages.new.main")}</option>
							<option value="footer">{t("admin.pages.new.footer")}</option>
						</Select>
					)}

					<Select
						name="status"
						label={t("admin.pages.new.status")}
						required
						value={(action.formData?.get("status") as string) || "draft"}
						error={action.value?.fieldErrors?.status?.[0]}
					>
						<option value="draft">{t("admin.pages.new.draft")}</option>
						<option value="published">{t("admin.pages.new.published")}</option>
					</Select>

					<VisibilitySelector
						value="public"
						options={scope.value.visibilities}
					/>

					<div class="flex gap-4">
						<Button type="submit" disabled={action.isRunning}>
							{action.isRunning
								? t("admin.pages.new.creating")
								: t("admin.pages.new.createPage")}
						</Button>
						<Button
							type="button"
							variant="secondary"
							onClick$={() => window.history.back()}
						>
							{t("admin.pages.new.cancel")}
						</Button>
					</div>
				</Form>
			</Card>
		</div>
	);
});
