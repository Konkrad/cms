/**
 * Core → theme data contract for the public user profile route (`/users/[userId]`).
 * Declared, not derived from the loader: this page shows ANOTHER user's data, so
 * every field that reaches it is listed here.
 */

export type PublicProfileViewData = {
	/** The profile's user id (props of the `userPage.sections` slot). */
	id: string;
	name: string;
	familyName: string;
	city: string | null;
	country: string | null;
	/** Public thumbnail URL (never the private full-size picture). */
	profilePictureUrl: string | null;
	badges: { id: string; label: string }[];
	communities: { name: string; url: string }[];
	isOwner: boolean;
	/** Owner only: the viewer's own login email, birth period and gender. */
	email?: string | null;
	birthPeriod?: BirthPeriodChoice | null;
	/** Owner only: the periods to choose from (the site's period length). */
	birthPeriodOptions?: BirthPeriodChoice[];
	sex?: string | null;
	/**
	 * What the person's profile says (#147): the marked answers of their onboarding form the
	 * viewer may see (members with a tier: values marked for members; managers: also those
	 * marked for managers; the person: all of their own; others: none).
	 */
	profileFields: ProfileFieldData[];
	/** Owner only: where they change those answers. */
	profileEditPath?: string | null;
	/** Owner only: the viewer's own form submissions (not those shown as profile fields). */
	submittedForms?: {
		id: string;
		title: string;
		submittedAt: string;
		/** The survey's page; null for workflow forms (no public page). */
		path: string | null;
		responseEntries: { question: string; answer: string }[];
	}[];
} | null;

/** One key of a profile (e.g. "Programme"), with the form's labels of its values. */
export interface ProfileFieldData {
	key: string;
	title: string;
	values: { value: string; label: string }[];
}

/** A birth period (e.g. 1990–1994): its first year, as stored, and its label. */
export interface BirthPeriodChoice {
	value: number;
	label: string;
}

/** A person found by the user search (public fields only: never an email). */
export type FoundUser = {
	id: string;
	displayName: string;
	/** Public thumbnail URL. */
	avatarUrl: string | null;
};
