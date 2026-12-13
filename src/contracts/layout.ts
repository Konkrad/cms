/**
 * Core → theme data contracts for the root layout chrome (Navigation, SiteFooter).
 *
 * The layout (`src/routes/layout.tsx`) owns the loaders/action; this barrel
 * re-exports the types theme chrome needs so it never calls a core loader
 * directly. `import type` only — these carry no runtime code.
 */
import type {
	useFooterMenuItems,
	useLogoutAction,
	useMenuItems,
} from "~/routes/layout";

export type MainMenuItems = ReturnType<typeof useMenuItems>["value"];
export type FooterMenuItems = ReturnType<typeof useFooterMenuItems>["value"];
export type LogoutAction = ReturnType<typeof useLogoutAction>;

/** The logged-in user as the nav needs it; the layout's `useUserSession` returns exactly this. */
export type NavUser = {
	id: string;
	displayName: string;
	/** May open the admin: holds a managing role (admin, moderator, representative) on a scope. */
	isAdmin: boolean;
	profilePictureSmallUrl: string | null;
	/** Open to-dos plus unread updates: shown as a count on the menu and "My profile". */
	waiting: number;
	/** Links of active modules for the user's menu (e.g. "My tickets"), after "My profile". */
	links: Array<{ label: string; url: string }>;
} | null;

/** Feeds the site serves (active modules' `feeds`, e.g. the RSS feed): head links and footer. */
export type FeedLinks = Array<{
	title: string;
	/** Site path, e.g. "/feed.xml". */
	href: string;
	type: string;
}>;
