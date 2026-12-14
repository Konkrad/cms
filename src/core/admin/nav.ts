import { t } from "~/core/i18n";

/**
 * Where a section sits in the admin's top bar, by how often it is used:
 * `daily` = a link in the bar (events, notes, articles, members), the other three are the
 * bar's drop-down menus. Core sections and module sections (manifest `admin.sections[].group`)
 * each name one. Rules: `.claude/skills/admin-ui/SKILL.md`.
 */
export const ADMIN_NAV_GROUPS = ["daily", "more", "setup", "system"] as const;
export type AdminNavGroup = (typeof ADMIN_NAV_GROUPS)[number];
export type AdminNavMenuId = Exclude<AdminNavGroup, "daily">;

export interface AdminNavLink {
	href: string;
	label: string;
	/** Sort key within its group. */
	order: number;
	/** Active only on this exact path (the overview), not on paths below it. */
	exact?: boolean;
	/** A number shown next to the label (open reviews). */
	count?: number;
}

export interface AdminNavMenu {
	id: AdminNavMenuId;
	label: string;
	links: AdminNavLink[];
}

export interface AdminNavModel {
	/** Overview and Reviews: the start of the bar. */
	start: AdminNavLink[];
	/** Daily work, links in the bar. */
	daily: AdminNavLink[];
	/** More, Setup, System: drop-downs; a menu without links is left out. */
	menus: AdminNavMenu[];
	/** Pages without an entry of their own (statistics), named in the breadcrumbs. */
	hidden: AdminNavLink[];
}

export interface AdminNavInput {
	/** Admin base URL of the current scope, e.g. "/admin/root". */
	basePath: string;
	/** The current scope is the root (the organisation): show the system sections. */
	isRoot: boolean;
	/** The user only reviews here (a coordinator): show the review queue only. */
	reviewOnly?: boolean;
	/** The user runs one item here (an event's organiser), nothing else: no links at all. */
	itemOnly?: boolean;
	/** Submissions in review the user may decide here. */
	pendingReviews?: number;
	/** Admin sections of active modules that exist on this scope. */
	sections?: {
		path: string;
		label: string;
		group: AdminNavGroup;
		order?: number;
	}[];
}

const MENU_LABELS: Record<AdminNavMenuId, () => string> = {
	more: () => t("admin.nav.menu.more"),
	setup: () => t("admin.nav.menu.setup"),
	system: () => t("admin.nav.menu.system"),
};

const EMPTY: AdminNavModel = { start: [], daily: [], menus: [], hidden: [] };

/** The admin top bar of one scope: which links appear where, in which order. */
export function buildAdminNav(input: AdminNavInput): AdminNavModel {
	const {
		basePath,
		isRoot,
		reviewOnly = false,
		itemOnly = false,
		pendingReviews = 0,
		sections = [],
	} = input;
	if (itemOnly) return EMPTY;
	const link = (path: string, label: string, order: number) => ({
		href: `${basePath}/${path}`,
		label,
		order,
	});
	const reviews: AdminNavLink = {
		...link("reviews", t("admin.nav.reviews"), 1),
		count: pendingReviews || undefined,
	};
	if (reviewOnly) return { ...EMPTY, start: [reviews] };

	const grouped: Record<AdminNavGroup, AdminNavLink[]> = {
		daily: [
			link("notes", t("admin.nav.notes"), 20),
			link("articles", t("admin.nav.articles"), 30),
			// The organisation's member list is the users list (with emails and tiers).
			link(isRoot ? "users" : "members", t("admin.nav.members"), 40),
		],
		more: [
			// Members with a tier, found by their profiles (#148).
			link("directory", t("admin.nav.directory"), 5),
			...(isRoot ? [link("pages", t("admin.nav.pages"), 10)] : []),
			link("forms", t("admin.nav.forms"), 50),
		],
		setup: [
			...(isRoot ? [link("badges", t("admin.nav.badges"), 10)] : []),
			link(
				"scope",
				isRoot ? t("admin.nav.organisation") : t("admin.nav.chapterSettings"),
				90,
			),
		],
		system: isRoot
			? [
					link("payments", t("admin.nav.payments"), 10),
					link("notifications", t("admin.nav.systemHealth"), 20),
				]
			: [],
	};
	for (const s of sections) {
		grouped[s.group].push(link(s.path, s.label, s.order ?? 1000));
	}
	const sorted = (links: AdminNavLink[]) =>
		[...links].sort((a, b) => a.order - b.order);

	return {
		start: [
			{ href: basePath, label: t("admin.nav.overview"), order: 0, exact: true },
			reviews,
		],
		daily: sorted(grouped.daily),
		menus: (["more", "setup", "system"] as const)
			.map((id) => ({
				id,
				label: MENU_LABELS[id](),
				links: sorted(grouped[id]),
			}))
			.filter((m) => m.links.length > 0),
		hidden: [link("statistics", t("admin.nav.statistics"), 0)],
	};
}

export interface AdminNavPosition {
	/** The entry the page belongs to (the longest matching link), if any. */
	link?: AdminNavLink;
	/** The drop-down that holds it, if it is in one. */
	menu?: AdminNavMenu;
	/** The link is not in the bar (statistics): it belongs below the overview. */
	hidden?: boolean;
}

const trimSlash = (path: string) =>
	path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;

/** Where a path sits in the nav: which entry is active and which menu holds it. */
export function navPosition(
	nav: AdminNavModel,
	pathname: string,
): AdminNavPosition {
	const path = trimSlash(pathname);
	const candidates: AdminNavPosition[] = [
		...nav.start.map((link) => ({ link })),
		...nav.daily.map((link) => ({ link })),
		...nav.menus.flatMap((menu) => menu.links.map((link) => ({ link, menu }))),
		...nav.hidden.map((link) => ({ link, hidden: true })),
	];
	let best: AdminNavPosition = {};
	for (const c of candidates) {
		const href = c.link?.href ?? "";
		const matches = c.link?.exact
			? path === href
			: path === href || path.startsWith(`${href}/`);
		if (matches && href.length > (best.link?.href.length ?? -1)) best = c;
	}
	return best;
}

export interface Crumb {
	label: string;
	href?: string;
}

export interface AdminCrumbsInput {
	/** The scope and its ancestors, root first; `href` where the user may open that admin. */
	trail: Crumb[];
	/** The site has chapters: the crumbs start at the organisation, else at the overview. */
	hasChapters: boolean;
	/** Admin base URL of the current scope. */
	basePath: string;
	nav: AdminNavModel;
}

/** Breadcrumbs for a path: where it starts, then its menu (as text) and its section. */
export function adminCrumbs(
	input: AdminCrumbsInput,
	pathname: string,
): Crumb[] {
	const { trail, hasChapters, basePath, nav } = input;
	const crumbs: Crumb[] = hasChapters
		? [...trail]
		: [{ label: t("admin.nav.overview"), href: basePath }];
	const { link, menu } = navPosition(nav, pathname);
	if (link && link.href !== basePath) {
		// A drop-down is no page: its name is plain text.
		if (menu) crumbs.push({ label: menu.label });
		crumbs.push({ label: link.label, href: link.href });
	}
	return crumbs;
}
