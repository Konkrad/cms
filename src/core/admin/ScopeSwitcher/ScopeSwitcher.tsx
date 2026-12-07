import { component$ } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import { t } from "~/core/i18n";

export interface ScopeSwitcherItem {
	id: string;
	label: string;
	/** Path depth (root = 0), for indentation. */
	depth: number;
	href: string;
}

/**
 * The left end of the admin top bar on a site with chapters: the chapter (or the organisation)
 * this admin belongs to, and a menu to the others the user manages (a plain <details> menu,
 * no JS needed). With only one, just its name.
 */
export const ScopeSwitcher = component$<{
	current: string;
	currentLabel: string;
	scopes: ScopeSwitcherItem[];
}>(({ current, currentLabel, scopes }) => {
	if (scopes.length < 2) {
		return (
			<strong class="mr-2 text-sm text-gray-900" data-testid="admin-scope">
				{currentLabel}
			</strong>
		);
	}
	return (
		<details class="relative mr-2" data-testid="scope-switcher">
			<summary
				class="flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-900 hover:bg-gray-50"
				aria-label={t("admin.scopeSwitcher.label", { name: currentLabel })}
			>
				<span data-testid="admin-scope">{currentLabel}</span>
				<span aria-hidden="true">▾</span>
			</summary>
			<ul class="absolute left-0 z-30 mt-1 max-h-80 w-64 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 text-sm text-gray-800 shadow-lg">
				{scopes.map((s) => (
					<li key={s.id}>
						<Link
							href={s.href}
							aria-current={s.id === current ? "page" : undefined}
							class={`block py-1.5 pr-3 hover:bg-gray-50 ${s.id === current ? "font-semibold" : ""}`}
							style={{ paddingLeft: `${0.75 + s.depth}rem` }}
						>
							{s.label}
						</Link>
					</li>
				))}
			</ul>
		</details>
	);
});
