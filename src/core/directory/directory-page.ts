import type { DirectoryViewData } from "~/contracts/directory";
import { requireAuth } from "~/core/auth/server-auth";
import { hasMembershipTier } from "~/core/forms/profile-values.service";
import { definePage } from "~/core/router/pages";
import { currentScope } from "~/core/router/scope-request";
import { getSubtreeIds } from "~/core/scopes/access";
import { directoryService } from "./directory.service";
import {
	directoryResults,
	filtersWithSelection,
	parseDirectoryQuery,
} from "./directory-query";

/**
 * The member directory (#148), served by the catch-all at `/members` and under every scope
 * (`/germany/members`: the members of Germany and its chapters). For members with a
 * membership tier only; it lists only them, by the profile values marked for members, where
 * they live and the modules' filters, never without a criterion. Server-only; the view is
 * `directory-views.tsx`.
 */
export const directoryPage = definePage({
	id: "core.directory",
	path: "/members",
	async load(event): Promise<DirectoryViewData> {
		const user = await requireAuth(event);
		if (!(await hasMembershipTier(user.id))) return { allowed: false };
		const scope = await currentScope(event);
		const viewer = {
			level: "members" as const,
			scopeIds: scope?.parentId ? await getSubtreeIds(scope.id) : undefined,
		};
		const filters = await directoryService.filters(viewer);
		const query = parseDirectoryQuery(event.url.searchParams, filters);
		const result = await directoryService.search(viewer, query);
		return {
			allowed: true,
			action: event.url.pathname,
			scopeName: scope?.parentId ? scope.name : null,
			filters: filtersWithSelection(filters, event.url.searchParams),
			...directoryResults(event.url, query, result),
		};
	},
});
