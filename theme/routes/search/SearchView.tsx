import { component$ } from "@qwik.dev/core";
import { t } from "~/contracts/i18n";
import type { SearchType, SearchViewData } from "~/contracts/search";
import { DirectoryFilters } from "~theme/shared/DirectoryFilters/DirectoryFilters";
import { PeopleList } from "~theme/shared/PeopleList/PeopleList";
import { StreamList } from "~theme/shared/StreamList/StreamList";

const chipLabel = (type: SearchType) =>
	({
		all: t("theme.search.typeAll"),
		people: t("theme.search.typePeople"),
		articles: t("theme.search.typeArticles"),
		notes: t("theme.search.typeNotes"),
	})[type];

/**
 * Themed search page (#57, #149): a plain GET form (works without JavaScript), type chips
 * with counts, and people (with the member directory's filters on their own list), articles
 * and notes.
 */
export const SearchView = component$<{ data: SearchViewData }>(({ data }) => {
	const searched = data.searched;
	const total = data.chips.find((c) => c.current)?.count ?? 0;
	const heading = (type: SearchType, more: string | null) => (
		<div class="flex items-baseline justify-between mb-4">
			<h2 class="text-xl font-semibold text-text-heading">{chipLabel(type)}</h2>
			{more && (
				<a
					href={more}
					class="text-sm text-primary hover:underline"
					data-testid={`search-more-${type}`}
				>
					{t("theme.search.viewAll")}
				</a>
			)}
		</div>
	);
	return (
		<div class="max-w-6xl mx-auto px-4 py-12" data-layout="search">
			<h1 class="font-semibold text-[36px] md:text-[44px] leading-[1.1] text-text-heading mb-6">
				{data.scopeName
					? t("theme.search.titleIn", { scope: data.scopeName })
					: t("theme.search.title")}
			</h1>
			{searched && data.query && (
				<p class="mb-6 text-2xl font-semibold text-text-heading">
					{t("theme.search.resultsFor", { query: data.query })}
				</p>
			)}
			<search class="block mb-6">
				<form method="get" action={data.action} class="flex flex-col gap-4">
					{data.type !== "all" && (
						<input type="hidden" name="type" value={data.type} />
					)}
					<div class="flex gap-2">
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
					</div>
					{data.type === "people" && data.peopleFilters.length > 0 && (
						<details
							open={data.activeFilters.length > 0}
							data-testid="search-filters"
						>
							<summary class="cursor-pointer text-sm font-medium text-text-secondary">
								{t("theme.search.filters")}
							</summary>
							<div class="mt-3">
								<DirectoryFilters filters={data.peopleFilters} />
							</div>
						</details>
					)}
				</form>
			</search>

			{searched && data.chips.length > 0 && (
				<nav
					class="flex flex-wrap gap-2 mb-8"
					aria-label={t("theme.search.types")}
					data-testid="search-chips"
				>
					{data.chips.map((c) => (
						<a
							key={c.type}
							href={c.current && c.type !== "all" ? data.chips[0].href : c.href}
							aria-current={c.current ? "page" : undefined}
							data-chip={c.type}
							class={[
								"inline-flex items-center gap-1.5 rounded border px-3 py-1 text-sm",
								c.current
									? "border-border-strong bg-bg-muted text-text-heading"
									: "border-border-strong text-text-secondary hover:border-primary hover:text-primary",
							]}
						>
							{t("theme.search.chip", {
								label: chipLabel(c.type),
								count: c.count,
							})}
							{c.current && c.type !== "all" && (
								<span aria-hidden="true" class="text-xs text-text-muted">
									⊗
								</span>
							)}
						</a>
					))}
					{data.activeFilters.map((f) => (
						<a
							key={f.removeHref}
							href={f.removeHref}
							aria-label={t("theme.search.removeFilter", { label: f.label })}
							class="inline-flex items-center gap-1.5 rounded border border-border-strong bg-bg-muted px-3 py-1 text-sm text-text-heading"
							data-testid="search-active-filter"
						>
							{f.label}
							<span aria-hidden="true" class="text-xs text-text-muted">
								⊗
							</span>
						</a>
					))}
				</nav>
			)}

			{searched && total === 0 && (
				<p class="text-text-muted py-8" data-testid="search-empty">
					{data.query
						? t("theme.search.noResults", { query: data.query })
						: t("theme.search.noMatches")}
				</p>
			)}
			{searched && total > 0 && (
				<div class="flex flex-col gap-12" data-testid="search-results">
					{data.people && data.people.items.length > 0 && (
						<section data-testid="search-people">
							{heading("people", data.people.moreHref)}
							<PeopleList people={data.people.items} highlight={data.query} />
							{data.peoplePaging &&
								(data.peoplePaging.prevHref || data.peoplePaging.nextHref) && (
									<nav class="mt-6 flex items-center justify-between text-sm">
										{data.peoplePaging.prevHref ? (
											<a
												href={data.peoplePaging.prevHref}
												class="text-primary hover:underline"
											>
												{t("theme.directory.previous")}
											</a>
										) : (
											<span />
										)}
										<span class="text-text-muted">
											{t("theme.directory.pageOf", {
												page: data.peoplePaging.page,
												pages: data.peoplePaging.pageCount,
											})}
										</span>
										{data.peoplePaging.nextHref ? (
											<a
												href={data.peoplePaging.nextHref}
												class="text-primary hover:underline"
											>
												{t("theme.directory.next")}
											</a>
										) : (
											<span />
										)}
									</nav>
								)}
						</section>
					)}
					{data.articles && data.articles.items.length > 0 && (
						<section data-testid="search-articles">
							{heading("articles", data.articles.moreHref)}
							<StreamList items={data.articles.items} />
						</section>
					)}
					{data.notes && data.notes.items.length > 0 && (
						<section data-testid="search-notes">
							{heading("notes", data.notes.moreHref)}
							<StreamList items={data.notes.items} />
						</section>
					)}
				</div>
			)}
		</div>
	);
});
