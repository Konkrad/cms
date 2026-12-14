import { t } from "~/core/i18n";
import { activeMenuLinks } from "~/core/registry/manifests";
import type { MenuLink } from "~/core/router/modules";

export type StaticMenuLink = MenuLink;

// Curated list of global static routes that do not come from the pages table.
const CORE_MENU_LINKS: StaticMenuLink[] = [
	{
		key: "communities",
		label: t("core.menu.communities"),
		url: "/communities",
	},
	{ key: "archive", label: t("core.menu.archive"), url: "/archive/all" },
	// For members with a tier; others see a page saying so (#148).
	{ key: "members", label: t("core.menu.members"), url: "/members" },
	{ key: "login", label: t("core.menu.login"), url: "/login" },
];

/** Core static links plus the menu links of active modules. */
export const getStaticMenuLinks = (): StaticMenuLink[] => [
	...CORE_MENU_LINKS,
	...activeMenuLinks,
];
