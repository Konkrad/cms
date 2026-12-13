import { or } from "drizzle-orm";
import type { StreamItemData } from "~/contracts/stream";
import { stream } from "~/core/content/stream.service";
import { toStreamCards } from "~/core/content/stream-cards";
import {
	type ContentFilter,
	scopeContentFilter,
} from "~/core/scopes/content-filter";
import { scopesService } from "~/core/scopes/scopes.service";

/**
 * The newest notes and articles of the communities the user belongs to (their personal home):
 * what each community's home page lists for them, together, each labelled with the community it
 * comes from. Empty when they belong to none. Server-only.
 */
export async function communityNews(
	user: { id: string },
	limit = 10,
): Promise<StreamItemData[]> {
	const scopes = await scopesService.listUserScopes(user.id);
	if (scopes.length === 0) return [];
	const filters = await Promise.all(
		scopes.map((scope) => scopeContentFilter(user, scope.id)),
	);
	// Any of the communities' listings: the same visibility rules, one query.
	const filter: ContentFilter = {
		...filters[0],
		where: (columns) =>
			or(...filters.map((f) => f.where(columns))) ?? filters[0].where(columns),
		matches: (item) => filters.some((f) => f.matches(item)),
	};
	const rows = await stream.recent(filter, limit);
	const names = new Map<string, string>();
	for (const id of new Set(rows.map((r) => r.scopeId))) {
		const scope = await scopesService.getById(id);
		if (scope) names.set(id, scope.name);
	}
	return toStreamCards(rows, {
		loggedIn: true,
		sources: Object.fromEntries(names),
	});
}
