import { $, isServer, useSignal, useTask$ } from "@qwik.dev/core";
import type { RequestEventCommon } from "@qwik.dev/router";
import { server$ } from "@qwik.dev/router";
import type {
	SearchFacet,
	SearchSuggestionPerson,
	SearchSuggestions,
	SearchType,
} from "~/contracts/search";
import { SEARCH_MIN_LENGTH } from "./limits";

/** Pause in typing before asking the server. */
const DEBOUNCE_MS = 200;
/** People opened from the search, kept in this browser only. */
const RECENT_KEY = "cms.search.recent";
const RECENT_MAX = 5;

const fetchSuggestions = server$(async function (
	query: string,
	type: SearchType,
	facet: string | null,
): Promise<SearchSuggestions> {
	const { getServerSession } = await import("~/core/auth/server-auth");
	const { searchSuggestions } = await import("./search-suggestions");
	const viewer = await getServerSession(this as RequestEventCommon);
	return searchSuggestions(viewer, String(query ?? ""), {
		type,
		facet: facet ? String(facet) : null,
	});
});

function readRecent(): SearchSuggestionPerson[] {
	try {
		const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
		return Array.isArray(list) ? list.slice(0, RECENT_MAX) : [];
	} catch {
		return [];
	}
}

/**
 * Headless composable for the search overlay (#149): set `open` when it opens, `query` while
 * the person types, `type` / `facet` when a chip is picked; `suggestions` follows after a
 * short pause (people, articles and notes with the matching words marked, or the picked
 * facet's values), `types` and `facets` are the chips the viewer may pick. `recent` lists the
 * people opened from the search before (`remember`), kept in this browser only. The theme
 * renders it.
 */
export function useSearchSuggestions() {
	const open = useSignal(false);
	const query = useSignal("");
	const type = useSignal<SearchType>("all");
	const facet = useSignal<string | null>(null);
	const suggestions = useSignal<SearchSuggestions | null>(null);
	const types = useSignal<SearchSuggestions["types"]>([]);
	const facets = useSignal<SearchFacet[]>([]);
	const recent = useSignal<SearchSuggestionPerson[]>([]);

	useTask$(({ track, cleanup }) => {
		const isOpen = track(() => open.value);
		const q = track(() => query.value).trim();
		const t = track(() => type.value);
		const f = track(() => facet.value);
		if (isServer || !isOpen) return;
		if (!f && q.length > 0 && q.length < SEARCH_MIN_LENGTH) {
			suggestions.value = null;
			return;
		}
		const timer = setTimeout(
			async () => {
				const result = await fetchSuggestions(q, t, f);
				// Something else may have been typed or picked meanwhile.
				if (query.value.trim() !== q || type.value !== t || facet.value !== f)
					return;
				if (!q && !f) {
					types.value = result.types;
					facets.value = result.facets;
				}
				suggestions.value = result;
			},
			q ? DEBOUNCE_MS : 0,
		);
		cleanup(() => clearTimeout(timer));
	});

	useTask$(({ track }) => {
		if (track(() => open.value) && !isServer) recent.value = readRecent();
	});

	/** Keeps a person opened from the search at the top of `recent`. */
	const remember = $((person: SearchSuggestionPerson) => {
		const plain = {
			...person,
			name: [{ text: person.name.map((s) => s.text).join("") }],
		};
		const list = [plain, ...readRecent().filter((p) => p.id !== person.id)];
		localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_MAX)));
	});

	return {
		open,
		query,
		type,
		facet,
		suggestions,
		types,
		facets,
		recent,
		remember,
		minLength: SEARCH_MIN_LENGTH,
	};
}
