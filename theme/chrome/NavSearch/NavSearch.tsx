import { $, component$, useSignal } from "@qwik.dev/core";
import { t } from "~/contracts/i18n";
import { useSearchSuggestions } from "~/core/search/useSearchSuggestions";
import { Marked } from "~theme/shared/Marked/Marked";

/**
 * The search box of the navigation (#149): a plain GET form to the search page (works without
 * JavaScript) that suggests people, articles and notes while typing, with "View all results".
 */
export const NavSearch = component$(() => {
	const { query, suggestions, minLength } = useSearchSuggestions();
	const open = useSignal(false);
	const root = useSignal<HTMLElement>();

	const close = $((e: FocusEvent) => {
		const next = e.relatedTarget as Node | null;
		if (!next || !root.value?.contains(next)) open.value = false;
	});

	const s = suggestions.value;
	const show =
		open.value && !!s && query.value.trim().length >= minLength && !!s.query;
	return (
		<search
			ref={root}
			class="relative"
			onFocusout$={close}
			onKeyDown$={(e) => {
				if (e.key === "Escape") open.value = false;
			}}
		>
			<form method="get" action="/search">
				<label for="nav-search-input" class="sr-only">
					{t("theme.navSearch.label")}
				</label>
				<input
					id="nav-search-input"
					type="search"
					name="q"
					autocomplete="off"
					maxLength={200}
					placeholder={t("theme.navSearch.placeholder")}
					value={query.value}
					onInput$={(_, el) => {
						query.value = el.value;
						open.value = true;
					}}
					onFocus$={() => {
						open.value = true;
					}}
					class="w-56 lg:w-64 px-3 py-2 border border-border-strong bg-surface text-sm text-text focus:outline-none focus:border-primary"
					data-testid="nav-search-input"
				/>
			</form>
			{show && s && (
				<div
					id="nav-search-suggestions"
					class="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] border border-border bg-surface py-2 shadow-lg"
					data-testid="nav-search-suggestions"
				>
					{s.people.length === 0 && s.items.length === 0 && (
						<p class="px-4 py-2 text-sm text-text-muted">
							{t("theme.navSearch.nothing")}
						</p>
					)}
					{s.people.length > 0 && (
						<div>
							<p class="px-4 pt-1 pb-1 text-xs font-semibold uppercase text-text-muted">
								{t("theme.search.typePeople")}
							</p>
							<ul>
								{s.people.map((p) => (
									<li key={p.id}>
										<a
											href={p.url}
											class="flex items-center gap-3 px-4 py-2 hover:bg-bg-muted"
											data-testid="nav-search-person"
										>
											{p.pictureUrl ? (
												<img
													src={p.pictureUrl}
													alt=""
													width={32}
													height={32}
													class="h-8 w-8 shrink-0 rounded-full object-cover"
												/>
											) : (
												<span class="h-8 w-8 shrink-0 rounded-full bg-border" />
											)}
											<span class="min-w-0">
												<span class="block truncate text-sm text-text-heading">
													<Marked segments={p.name} />
												</span>
												{p.line && (
													<span class="block truncate text-xs text-text-muted">
														{p.line}
													</span>
												)}
											</span>
										</a>
									</li>
								))}
							</ul>
						</div>
					)}
					{s.items.length > 0 && (
						<div>
							<p class="px-4 pt-2 pb-1 text-xs font-semibold uppercase text-text-muted">
								{t("theme.navSearch.content")}
							</p>
							<ul>
								{s.items.map((item) => (
									<li key={item.url}>
										<a
											href={item.url}
											class="block px-4 py-2 text-sm hover:bg-bg-muted"
											data-testid="nav-search-item"
										>
											<span class="mr-2 text-xs text-text-muted">
												{item.type === "article"
													? t("theme.navSearch.article")
													: t("theme.navSearch.note")}
											</span>
											<span class="text-text">
												<Marked segments={item.text} />
											</span>
										</a>
									</li>
								))}
							</ul>
						</div>
					)}
					<a
						href={s.allUrl}
						class="mt-1 block border-t border-border px-4 pt-2 text-sm font-medium text-primary hover:underline"
						data-testid="nav-search-all"
					>
						{t("theme.navSearch.viewAll", { query: s.query })}
					</a>
				</div>
			)}
		</search>
	);
});
