/**
 * Core → theme data contract for the member directory (`/members`, or `/<scope>/members` for a
 * chapter's members; #148). It shows OTHER users: every field that reaches the page is listed
 * here. Only members with a membership tier use it and are listed in it.
 */

export interface DirectoryFilterData {
	/** The query parameter (`v.programme`, `country`, `city`, `m.qualifications.type`). */
	param: string;
	title: string;
	options: { value: string; label: string; count?: number }[];
	/** Values picked now. */
	selected: string[];
}

export interface DirectoryPersonData {
	id: string;
	name: string;
	familyName: string;
	/** Public thumbnail URL. */
	pictureUrl: string | null;
	/** Role and place ("Local Rep Stockholm · Stockholm, Sweden"). */
	line: string;
	profileUrl: string;
}

export type DirectoryViewData =
	| {
			/** The viewer may not use the directory (no membership tier). */
			allowed: false;
	  }
	| {
			allowed: true;
			/** Where the filter form sends the query (this page). */
			action: string;
			/** The chapter searched, when not the whole organisation. */
			scopeName: string | null;
			filters: DirectoryFilterData[];
			/** Part of a name, as typed. */
			name: string;
			minName: number;
			/** A criterion was given: without one nobody is listed. */
			searched: boolean;
			people: DirectoryPersonData[];
			total: number;
			page: number;
			pageCount: number;
			prevHref: string | null;
			nextHref: string | null;
	  };
