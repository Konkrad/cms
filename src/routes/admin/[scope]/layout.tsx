import { component$, Slot } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button/Button";
import { AdminNav } from "~/core/admin/AdminNav";
import { Breadcrumbs } from "~/core/admin/Breadcrumbs";
import { buildAdminNav } from "~/core/admin/nav";
import { ScopeSwitcher } from "~/core/admin/ScopeSwitcher";
import { ROOT_ONLY_SECTIONS } from "~/core/admin/sections";
import { t } from "~/core/i18n";
import { activeAdminSections } from "~/core/registry/manifests";
import { itemManagerAccess } from "~/core/registry/module-admin";
import { pendingReviewCount } from "~/core/reviews/reviews";
import { sectionAllowedOn } from "~/core/router/modules";
import { adminUrl, scopeUrl } from "~/core/router/scope-path";
import {
	ADMIN_ACCESS,
	canManageScope,
	listManagedScopes,
	REVIEW_ACCESS,
	requireScopeRole,
} from "~/core/scopes/access";
import { scopesService } from "~/core/scopes/scopes.service";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";

/**
 * The admin shell of one scope (`/admin/[scope]/…`): authorizes a managing role on the scope
 * (inherited downward), answers 404 for a section that does not exist on this scope (a core
 * system section on another scope than the root, a module section whose manifest `scopes`
 * rule excludes the scope's kind), and builds the top bar (`buildAdminNav`), the scope switcher
 * (scopes the user manages) and the scope trail for the breadcrumbs. Rules for the frame:
 * `.claude/skills/admin-ui/SKILL.md`.
 */
export const useScopeAdmin = routeLoader$(async (event) => {
	const [, , , section = "", itemId] = event.url.pathname.split("/");
	// Someone who runs one item without a role on the scope (an event's organiser) gets into
	// that item's pages only (`itemManagers` in the module's manifest).
	const itemAccess = await itemManagerAccess(event, section, itemId);
	// The review queue is also open to coordinators, who have no other admin section.
	const { user, scope, ancestors } =
		itemAccess ??
		(await requireScopeRole(
			event,
			section === "reviews" ? REVIEW_ACCESS : ADMIN_ACCESS,
		));
	const itemOnly = itemAccess !== null;
	const isRoot = scope.parentId === null;
	const reviewOnly =
		itemOnly || !(await canManageScope(user, scope.id, ADMIN_ACCESS));
	const moduleSection = activeAdminSections.find((s) => s.path === section);
	if (
		(!isRoot && ROOT_ONLY_SECTIONS.includes(section)) ||
		(moduleSection && !sectionAllowedOn(moduleSection, scope))
	) {
		throw event.error(404, "Not found");
	}

	const managed = await listManagedScopes(user);
	const managedIds = new Set(managed.map((s) => s.id));
	// Coordinators switch between the review queues of the scopes they review.
	const switchable = await listManagedScopes(user, REVIEW_ACCESS);
	const label = (s: { parentId: string | null; name: string }) =>
		s.parentId === null ? t("admin.layout.organisation") : s.name;
	return assertNoPrivateFields({
		isRoot,
		scope: { id: scope.id, label: label(scope), path: scope.path },
		// Without chapters the admin is one place: no switcher, crumbs start at the overview.
		hasChapters:
			!isRoot || (await scopesService.getChildren(scope.id)).length > 0,
		adminBase: adminUrl(scope.path),
		// Ancestors link to their admin only where the user manages them.
		trail: [...ancestors, scope].map((s) => ({
			label: label(s),
			href: managedIds.has(s.id) ? adminUrl(s.path) : undefined,
		})),
		switcher: switchable.map((s) => ({
			id: s.id,
			label: label(s),
			depth: s.path.split("/").filter(Boolean).length,
			href: managedIds.has(s.id)
				? adminUrl(s.path)
				: adminUrl(s.path, "reviews"),
		})),
		nav: buildAdminNav({
			basePath: adminUrl(scope.path),
			isRoot,
			reviewOnly,
			itemOnly,
			pendingReviews: itemOnly ? 0 : await pendingReviewCount(user, scope),
			// Module sections that exist on this scope (manifest `scopes`: root, all or kinds).
			sections: activeAdminSections
				.filter((s) => sectionAllowedOn(s, scope))
				.map(({ path, label, group, order }) => ({
					path,
					label,
					group,
					order,
				})),
		}),
	});
});

export default component$(() => {
	const admin = useScopeAdmin();
	const a = admin.value;

	return (
		<div class="min-h-screen bg-gray-50">
			<header class="border-b border-gray-200 bg-white">
				<div class="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2">
					{a.hasChapters && (
						<ScopeSwitcher
							current={a.scope.id}
							currentLabel={a.scope.label}
							scopes={a.switcher}
						/>
					)}
					<AdminNav nav={a.nav} />
					<div class="ml-auto">
						<Button href={scopeUrl(a.scope.path)} variant="secondary" size="sm">
							{t("admin.layout.viewSite")}
						</Button>
					</div>
				</div>
			</header>
			<main class="mx-auto max-w-7xl px-4 py-5 md:py-6">
				<Breadcrumbs
					trail={a.trail}
					hasChapters={a.hasChapters}
					basePath={a.adminBase}
					nav={a.nav}
				/>
				<Slot />
			</main>
		</div>
	);
});
