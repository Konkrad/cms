import type { RequestEventCommon } from "@qwik.dev/router";
import { sectionAllowedOn } from "~/core/router/modules";
import { adminUrl } from "~/core/router/scope-path";
import {
	ADMIN_ACCESS,
	canManageScope,
	currentUser,
	getAncestors,
	requestScope,
	requireScopeRole,
	type ScopeAccess,
} from "~/core/scopes/access";
import {
	activeAdminSections,
	allModules,
	requireActiveModule,
} from "./manifests";

export interface ModuleAdminOptions {
	/** Module id. */
	module: string;
	/**
	 * The admin section (its `path` in the manifest); default: the module id. The section's
	 * `scopes` rule decides on which scopes it exists (404 elsewhere).
	 */
	section?: string;
}

export interface ModuleAdminAccess extends ScopeAccess {
	/** The URL's scope is the root. */
	isRoot: boolean;
	/** Admin base URL of the URL's scope, e.g. "/admin/germany.berlin". */
	adminBase: string;
}

/**
 * Admin guard for module admin loaders/actions. Call as the first statement (before any try
 * block): `requireScopeRole` with a managing role on the URL's `[scope]` (admin, moderator or
 * representative, inherited downward), then 404 when the module is inactive or its section does
 * not exist on this scope (the manifest's `scopes`: root, all, or a list of kinds).
 */
export async function requireModuleAdmin(
	event: RequestEventCommon,
	{ module, section = module }: ModuleAdminOptions,
): Promise<ModuleAdminAccess> {
	const access = await requireScopeRole(
		event as Parameters<typeof requireScopeRole>[0],
		ADMIN_ACCESS,
	);
	requireActiveModule(event, module);
	const definition = allModules
		.find((m) => m.id === module)
		?.admin?.sections.find((s) => s.path === section);
	if (!definition || !sectionAllowedOn(definition, access.scope)) {
		throw event.error(404, "Not found");
	}
	return {
		...access,
		isRoot: access.scope.parentId === null,
		adminBase: adminUrl(access.scope.path),
	};
}

export interface ModuleItemAdminAccess extends ModuleAdminAccess {
	/** In only as a manager of this one item (no role on the scope): no other admin page. */
	itemManagerOnly: boolean;
}

/**
 * The scope access of a person who runs one item of an admin section without a role on the
 * scope (the section's `itemManagers`, e.g. an event's added organisers), or null: not logged
 * in, unknown scope, a manager of the scope anyway, or not this item's manager. For core's admin
 * layout and `requireModuleItemAdmin`. Does not check that the item lies in the scope: the
 * module's guard does.
 */
export async function itemManagerAccess(
	event: RequestEventCommon,
	section: string,
	itemId: string | undefined,
): Promise<ScopeAccess | null> {
	if (!itemId) return null;
	const definition = activeAdminSections.find((s) => s.path === section);
	if (!definition?.itemManagers) return null;
	const user = await currentUser(event as Parameters<typeof currentUser>[0]);
	if (!user) return null;
	const scope = await requestScope(event);
	if (!scope || (await canManageScope(user, scope.id, ADMIN_ACCESS)))
		return null;
	if (!sectionAllowedOn(definition, scope)) return null;
	if (!(await definition.itemManagers(user.id, itemId))) return null;
	return { user, scope, ancestors: await getAncestors(scope.id) };
}

/**
 * Admin guard for the pages and actions of ONE item (`/admin/<scope>/<section>/<id>/…`): like
 * `requireModuleAdmin`, but also lets in the item's managers without a role on the scope (the
 * section's `itemManagers`, e.g. an event's organisers). Call as the first statement. The
 * caller still checks that the item lies in the URL scope's subtree.
 */
export async function requireModuleItemAdmin(
	event: RequestEventCommon,
	{ module, section = module, itemId }: ModuleAdminOptions & { itemId: string },
): Promise<ModuleItemAdminAccess> {
	const item = await itemManagerAccess(event, section, itemId);
	if (!item)
		return {
			...(await requireModuleAdmin(event, { module, section })),
			itemManagerOnly: false,
		};
	requireActiveModule(event, module);
	return {
		...item,
		isRoot: item.scope.parentId === null,
		adminBase: adminUrl(item.scope.path),
		itemManagerOnly: true,
	};
}
