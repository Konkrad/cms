import { isServer, useSignal, useTask$ } from "@qwik.dev/core";
import type { RequestEventCommon } from "@qwik.dev/router";
import { server$ } from "@qwik.dev/router";
import type { SearchSuggestions } from "~/contracts/search";
import { SEARCH_MIN_LENGTH } from "./limits";

/** Pause in typing before asking the server. */
const DEBOUNCE_MS = 200;

const fetchSuggestions = server$(async function (
	query: string,
): Promise<SearchSuggestions> {
	const { getServerSession } = await import("~/core/auth/server-auth");
	const { searchSuggestions } = await import("./search-suggestions");
	const viewer = await getServerSession(this as RequestEventCommon);
	return searchSuggestions(viewer, String(query ?? ""));
});

/**
 * Headless composable for the search box in the navigation (#149): set `query` while the
 * person types; `suggestions` follows after a short pause (people, articles and notes with the
 * matching words marked; null while the query is too short). The theme renders it.
 */
export function useSearchSuggestions() {
	const query = useSignal("");
	const suggestions = useSignal<SearchSuggestions | null>(null);
	const loading = useSignal(false);

	useTask$(({ track, cleanup }) => {
		const q = track(() => query.value).trim();
		if (isServer) return;
		if (q.length < SEARCH_MIN_LENGTH) {
			suggestions.value = null;
			loading.value = false;
			return;
		}
		loading.value = true;
		const timer = setTimeout(async () => {
			const result = await fetchSuggestions(q);
			// A later query may have been typed meanwhile.
			if (query.value.trim() !== q) return;
			suggestions.value = result;
			loading.value = false;
		}, DEBOUNCE_MS);
		cleanup(() => clearTimeout(timer));
	});

	return { query, suggestions, loading, minLength: SEARCH_MIN_LENGTH };
}
