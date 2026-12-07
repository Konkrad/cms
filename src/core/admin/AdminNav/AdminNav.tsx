import {
	$,
	component$,
	useOnDocument,
	useSignal,
	useTask$,
} from "@qwik.dev/core";
import { Link, useLocation } from "@qwik.dev/router";
import {
	type AdminNavLink,
	type AdminNavMenu,
	type AdminNavModel,
	navPosition,
} from "~/core/admin/nav";
import { t } from "~/core/i18n";

const itemClass = (active: boolean) =>
	`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm transition-colors ${
		active
			? "bg-blue-50 text-blue-700 font-semibold"
			: "text-gray-700 font-medium hover:bg-gray-100 hover:text-gray-900"
	}`;

const NavLink = component$<{ link: AdminNavLink; active: boolean }>(
	({ link, active }) => (
		<Link
			href={link.href}
			aria-current={active ? "page" : undefined}
			class={itemClass(active)}
		>
			{link.label}
			{link.count !== undefined && (
				<span class="min-w-5 rounded-full bg-orange-700 px-1.5 text-center text-xs font-bold text-white">
					{link.count}
				</span>
			)}
		</Link>
	),
);

/** A drop-down of the bar; while one of its pages is open its label names that page. */
const NavMenu = component$<{ menu: AdminNavMenu; activeHref?: string }>(
	({ menu, activeHref }) => {
		const open = useSignal(false);
		const root = useSignal<HTMLElement>();
		const location = useLocation();
		useTask$(({ track }) => {
			track(() => location.url.pathname);
			open.value = false;
		});
		useOnDocument(
			"click",
			$((e: Event) => {
				if (open.value && !root.value?.contains(e.target as Node)) {
					open.value = false;
				}
			}),
		);
		const current = menu.links.find((l) => l.href === activeHref);
		return (
			<div ref={root} class="relative" data-testid={`admin-menu-${menu.id}`}>
				<button
					type="button"
					class={itemClass(current !== undefined || open.value)}
					aria-expanded={open.value}
					onClick$={() => {
						open.value = !open.value;
					}}
				>
					{current
						? t("admin.nav.menuCurrent", {
								menu: menu.label,
								page: current.label,
							})
						: menu.label}
					<span aria-hidden="true">▾</span>
				</button>
				<ul
					class={`${open.value ? "flex" : "hidden"} absolute left-0 z-30 mt-1 min-w-52 flex-col rounded-lg border border-gray-200 bg-white p-1.5 shadow-lg`}
				>
					{menu.links.map((link) => (
						<li key={link.href}>
							<Link
								href={link.href}
								aria-current={link === current ? "page" : undefined}
								class={`block rounded-md px-3 py-2 text-sm text-gray-800 hover:bg-gray-100 ${
									link === current ? "bg-blue-50 font-semibold" : ""
								}`}
							>
								{link.label}
							</Link>
						</li>
					))}
				</ul>
			</div>
		);
	},
);

const Divider = () => (
	<span aria-hidden="true" class="mx-1 hidden h-5 w-px bg-gray-300 sm:block" />
);

/**
 * The admin top bar of one scope: Overview · Reviews | daily sections | More, Setup, System
 * (see `buildAdminNav`). Rules: `.claude/skills/admin-ui/SKILL.md`.
 */
export const AdminNav = component$<{ nav: AdminNavModel }>(({ nav }) => {
	const location = useLocation();
	const activeHref = navPosition(nav, location.url.pathname).link?.href;
	return (
		<nav
			aria-label={t("admin.nav.label")}
			class="flex flex-wrap items-center gap-0.5"
			data-testid="admin-nav"
		>
			{nav.start.map((link) => (
				<NavLink
					key={link.href}
					link={link}
					active={link.href === activeHref}
				/>
			))}
			{nav.daily.length > 0 && <Divider />}
			{nav.daily.map((link) => (
				<NavLink
					key={link.href}
					link={link}
					active={link.href === activeHref}
				/>
			))}
			{nav.menus.length > 0 && <Divider />}
			{nav.menus.map((menu) => (
				<NavMenu key={menu.id} menu={menu} activeHref={activeHref} />
			))}
		</nav>
	);
});
