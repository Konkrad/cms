import { component$ } from "@qwik.dev/core";
import { t } from "~/contracts/i18n";
import type { SearchViewData } from "~/contracts/search";
import { StreamList } from "~theme/shared/StreamList/StreamList";

/** Themed search page: a plain GET form (works without JavaScript) and the matching articles. */
export const SearchView = component$<{ data: SearchViewData }>(({ data }) => {
	const searched = data.query.length >= data.minLength;
	return (
		<div class="max-w-6xl mx-auto px-4 py-12" data-layout="search">
			<h1 class="font-semibold text-[36px] md:text-[44px] leading-[1.1] text-text-heading mb-6">
				{data.scopeName
					? t("theme.search.titleIn", { scope: data.scopeName })
					: t("theme.search.title")}
			</h1>
			<search class="block mb-10">
				<form method="get" action={data.action} class="flex gap-2">
					<label for="search-query" class="sr-only">
						{t("theme.search.label")}
					</label>
					<input
						id="search-query"
						type="search"
						name="q"
						value={data.query}
						minLength={data.minLength}
						maxLength={200}
						placeholder={t("theme.search.placeholder")}
						class="flex-1 min-w-0 px-4 py-3 border border-border-strong bg-surface text-text focus:outline-none focus:border-primary"
						data-testid="search-input"
					/>
					<button
						type="submit"
						class="px-6 py-3 bg-primary text-white font-medium hover:opacity-90"
					>
						{t("theme.search.submit")}
					</button>
				</form>
			</search>

			{searched && data.items.length === 0 && (
				<p class="text-text-muted py-8" data-testid="search-empty">
					{t("theme.search.noResults", { query: data.query })}
				</p>
			)}
			{searched && data.items.length > 0 && (
				<div data-testid="search-results">
					<p class="text-sm text-text-secondary mb-6">
						{t("theme.search.results", {
							count: data.items.length,
							query: data.query,
						})}
					</p>
					<StreamList items={data.items} />
				</div>
			)}
		</div>
	);
});
