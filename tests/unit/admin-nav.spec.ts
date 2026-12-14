import { describe, expect, it } from "vitest";
import { adminCrumbs, buildAdminNav, navPosition } from "~/core/admin/nav";

const hrefs = (nav: ReturnType<typeof buildAdminNav>) => ({
	start: nav.start.map((l) => l.href),
	daily: nav.daily.map((l) => l.href),
	menus: Object.fromEntries(
		nav.menus.map((m) => [m.id, m.links.map((l) => l.href)]),
	),
});

const rootNav = () =>
	buildAdminNav({
		basePath: "/admin/root",
		isRoot: true,
		pendingReviews: 3,
		sections: [
			{ path: "jobs", label: "Jobs", group: "more", order: 40 },
			{ path: "events", label: "Events", group: "daily", order: 10 },
			{ path: "qualifications", label: "Q", group: "setup", order: 20 },
		],
	});

describe("buildAdminNav", () => {
	it("puts the root's sections in the bar and its menus, module sections in their place", () => {
		const nav = rootNav();
		expect(hrefs(nav)).toEqual({
			start: ["/admin/root", "/admin/root/reviews"],
			daily: [
				"/admin/root/events",
				"/admin/root/notes",
				"/admin/root/articles",
				"/admin/root/users",
			],
			menus: {
				more: [
					"/admin/root/pages",
					"/admin/root/jobs",
					"/admin/root/forms",
					"/admin/root/newsletter",
				],
				setup: [
					"/admin/root/badges",
					"/admin/root/qualifications",
					"/admin/root/scope",
				],
				system: ["/admin/root/payments", "/admin/root/notifications"],
			},
		});
		expect(nav.start[0].exact).toBe(true);
		expect(nav.start[1].count).toBe(3);
		// The organisation's users list is its member list.
		expect(nav.daily[3].label).toBe("Members");
	});

	it("shows members, the chapter's settings and no system menu below the root", () => {
		const nav = buildAdminNav({ basePath: "/admin/germany", isRoot: false });
		const { daily, menus } = hrefs(nav);
		expect(daily).toContain("/admin/germany/members");
		expect(menus.setup).toEqual(["/admin/germany/scope"]);
		expect(menus.system).toBeUndefined();
		expect(nav.start[1].count).toBeUndefined();
	});

	it("shows only the review queue to a reviewer and nothing to an item manager", () => {
		const reviewer = buildAdminNav({
			basePath: "/admin/germany",
			isRoot: false,
			reviewOnly: true,
		});
		expect(hrefs(reviewer)).toEqual({
			start: ["/admin/germany/reviews"],
			daily: [],
			menus: {},
		});
		const organiser = buildAdminNav({
			basePath: "/admin/germany",
			isRoot: false,
			reviewOnly: true,
			itemOnly: true,
		});
		expect(hrefs(organiser)).toEqual({ start: [], daily: [], menus: {} });
	});
});

describe("navPosition", () => {
	it("finds the entry and its menu for a page and the pages below it", () => {
		const nav = rootNav();
		expect(navPosition(nav, "/admin/root").link?.href).toBe("/admin/root");
		const item = navPosition(nav, "/admin/root/jobs/12/edit/");
		expect(item.link?.href).toBe("/admin/root/jobs");
		expect(item.menu?.id).toBe("more");
		expect(navPosition(nav, "/admin/root/statistics").hidden).toBe(true);
		expect(navPosition(nav, "/admin/root/nothing").link).toBeUndefined();
	});
});

describe("adminCrumbs", () => {
	const trail = [
		{ label: "Organisation", href: "/admin/root" },
		{ label: "Berlin", href: "/admin/germany.berlin" },
	];

	it("starts at the overview without chapters and names the menu as text", () => {
		const crumbs = adminCrumbs(
			{
				trail: trail.slice(0, 1),
				hasChapters: false,
				basePath: "/admin/root",
				nav: rootNav(),
			},
			"/admin/root/qualifications",
		);
		expect(crumbs).toEqual([
			{ label: "Overview", href: "/admin/root" },
			{ label: "Setup" },
			{ label: "Q", href: "/admin/root/qualifications" },
		]);
	});

	it("starts at the organisation with chapters", () => {
		const nav = buildAdminNav({
			basePath: "/admin/germany.berlin",
			isRoot: false,
			sections: [{ path: "events", label: "Events", group: "daily" }],
		});
		const crumbs = adminCrumbs(
			{ trail, hasChapters: true, basePath: "/admin/germany.berlin", nav },
			"/admin/germany.berlin/events/7/details",
		);
		expect(crumbs.map((c) => c.label)).toEqual([
			"Organisation",
			"Berlin",
			"Events",
		]);
	});
});
