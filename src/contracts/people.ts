/**
 * Core → theme data contract for the people search (`/people`, logged-in members): find
 * people by name and by what modules let members search by (e.g. qualifications marked
 * searchable). Results are public profiles only.
 */

export type PeopleFilterField = {
	/** Query parameter of the filter. */
	id: string;
	label: string;
	options: Array<{ value: string; label: string }>;
	/** The picked value ("" = any). */
	selected: string;
};

export type PersonCardData = {
	id: string;
	displayName: string;
	avatarUrl: string | null;
	profileUrl: string;
};

export type PeopleViewData = {
	/** Where the form sends the query (this page). */
	action: string;
	name: string;
	/** Shorter names are not searched. */
	nameMinLength: number;
	filters: PeopleFilterField[];
	/** Whether a search was made (a name or a filter given). */
	searched: boolean;
	people: PersonCardData[];
};
