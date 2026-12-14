import type {
	SearchSuggestionItem,
	SearchSuggestions,
} from "~/contracts/search";
import { toStreamCards } from "~/core/content/stream-cards";
import { directoryService } from "~/core/directory/directory.service";
import { hasMembershipTier } from "~/core/forms/profile-values.service";
import type { AccessUser } from "~/core/scopes/access";
import { scopeContentFilter } from "~/core/scopes/content-filter";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { buildProfileUrl } from "~/core/users/format";
import { searchMatch, searchService } from "./search.service";

/** Suggestions of each kind while typing. */
const PEOPLE = 4;
const ITEMS = 5;

/**
 * Suggestions while typing in the navigation (#149), server-only: the best matching people
 * (only for members with a tier, among members with a tier, the member directory's rules),
 * articles and notes of the whole site the viewer may see, with the matching words marked.
 */
export async function searchSuggestions(
	viewer: AccessUser,
	rawQuery: string,
): Promise<SearchSuggestions> {
	const query = rawQuery.trim().slice(0, 200);
	const allUrl = `/search?${new URLSearchParams({ q: query })}`;
	if (!searchMatch(query)) return { query, people: [], items: [], allUrl };

	const findsPeople = !!viewer && (await hasMembershipTier(viewer.id));
	const matches = findsPeople ? searchService.people(query) : [];
	const people = (
		await directoryService.peopleInOrder(
			{ level: "members" },
			matches.map((m) => m.id),
		)
	).slice(0, PEOPLE);
	const names = new Map(matches.map((m) => [m.id, m.name]));

	const filter = await scopeContentFilter(viewer);
	const [articles, notes] = await Promise.all([
		searchService.content(filter, query, "article"),
		searchService.content(filter, query, "note"),
	]);
	const rows = [...(await articles.rows(ITEMS)), ...(await notes.rows(ITEMS))];
	const cards = await toStreamCards(rows, { loggedIn: !!viewer });
	const marked = {
		article: searchService.highlights(
			"article",
			query,
			cards.filter((c) => c.type === "article").map((c) => c.id),
		),
		note: searchService.highlights(
			"note",
			query,
			cards.filter((c) => c.type === "note").map((c) => c.id),
		),
	};
	// Articles first (their titles say most), then notes, at most ITEMS together.
	const items = cards.slice(0, ITEMS).map(
		(c): SearchSuggestionItem => ({
			type: c.type,
			text: marked[c.type].get(c.id) ?? [
				{ text: c.type === "article" ? c.title : "" },
			],
			url: c.url,
		}),
	);

	return assertNoPrivateFields({
		query,
		allUrl,
		items,
		people: people.map((p) => ({
			id: p.id,
			name: names.get(p.id) ?? [{ text: `${p.name} ${p.familyName}` }],
			line: p.line,
			pictureUrl: p.pictureUrl,
			url: buildProfileUrl(p),
		})),
	});
}
