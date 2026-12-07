import { component$ } from "@qwik.dev/core";
import { Link, useLocation } from "@qwik.dev/router";
import { type AdminCrumbsInput, adminCrumbs } from "~/core/admin/nav";
import { t } from "~/core/i18n";

/**
 * One line above every admin page. On a section's sub page (an item) the section stays a
 * link, so it is the way back; the page's own heading names the item.
 */
export const Breadcrumbs = component$<AdminCrumbsInput>((props) => {
	const location = useLocation();
	const path = location.url.pathname.replace(/\/$/, "") || "/";
	const crumbs = adminCrumbs(props, path);
	return (
		<nav
			aria-label={t("admin.breadcrumbs.label")}
			class="mb-4 flex flex-wrap items-center gap-2 text-sm text-gray-600"
			data-testid="admin-breadcrumbs"
		>
			{crumbs.map((crumb, index) => {
				const here = crumb.href === path;
				return (
					<span key={index} class="flex items-center gap-2">
						{index > 0 && <span aria-hidden="true">›</span>}
						{crumb.href && !here ? (
							<Link href={crumb.href} class="text-blue-700 hover:underline">
								{crumb.label}
							</Link>
						) : (
							<span
								class="font-medium text-gray-900"
								aria-current={here ? "page" : undefined}
							>
								{crumb.label}
							</span>
						)}
					</span>
				);
			})}
		</nav>
	);
});
