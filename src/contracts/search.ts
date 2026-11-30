/**
 * Core → theme data contract for the search page (`/search`, or `/<scope>/search` to search
 * what that scope's listings show). Results are the articles the viewer may see, best first.
 */
import type { StreamItemData } from "~/contracts/stream";

export type SearchViewData = {
	/** The query as typed (empty before the first search). */
	query: string;
	/** Where the search form sends the query (this page). */
	action: string;
	/** Shorter queries are not searched. */
	minLength: number;
	/** The scope searched, when not the whole site. */
	scopeName: string | null;
	items: StreamItemData[];
};
