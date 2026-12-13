import { $, useStore } from "@qwik.dev/core";
import type { FoundUser } from "~/contracts/users";

/**
 * Searching people by name as you type, through the user search endpoint (public fields
 * only). Shared by the admin's people dialogs and the ticket form's participant search, so
 * there is one search with one set of rules; each screen renders the results its own way.
 * `error` is "login" when the session has ended, "failed" otherwise.
 */
export function useUserSearch() {
	const state = useStore<{
		query: string;
		results: FoundUser[];
		loading: boolean;
		error: "login" | "failed" | null;
		/** Counts requests, so a slow answer never replaces a newer one. */
		seq: number;
	}>({ query: "", results: [], loading: false, error: null, seq: 0 });

	const search$ = $(async (query: string) => {
		state.query = query;
		const seq = ++state.seq;
		if (query.trim().length < 2) {
			state.results = [];
			state.loading = false;
			state.error = null;
			return;
		}
		state.loading = true;
		state.error = null;
		try {
			const res = await fetch(
				`/api/users/search?q=${encodeURIComponent(query.trim())}`,
				{ credentials: "same-origin", headers: { Accept: "application/json" } },
			);
			if (seq !== state.seq) return;
			if (!res.ok) {
				state.results = [];
				state.error = res.status === 401 ? "login" : "failed";
				return;
			}
			const payload = (await res.json()) as { users?: FoundUser[] };
			if (seq !== state.seq) return;
			state.results = payload.users ?? [];
		} catch {
			if (seq === state.seq) {
				state.results = [];
				state.error = "failed";
			}
		} finally {
			if (seq === state.seq) state.loading = false;
		}
	});

	const clear$ = $(() => {
		state.seq++;
		state.query = "";
		state.results = [];
		state.loading = false;
		state.error = null;
	});

	return { state, search$, clear$ };
}
