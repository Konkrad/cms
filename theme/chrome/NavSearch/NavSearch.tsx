import { $, component$, useSignal, useTask$ } from "@qwik.dev/core";
import { t } from "~/contracts/i18n";
import type { SearchType } from "~/contracts/search";
import { useSearchSuggestions } from "~/core/search/useSearchSuggestions";
import { Marked } from "~theme/shared/Marked/Marked";

const SearchIcon = ({ size = "h-5 w-5" }: { size?: string }) => (
	<svg
		aria-hidden="true"
		class={size}
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		viewBox="0 0 24 24"
	>
		<circle cx="11" cy="11" r="7" />
		<path stroke-linecap="round" d="m20 20-3.5-3.5" />
	</svg>
);

const typeLabel = (type: SearchType) =>
	({
		all: t("theme.search.typeAll"),
		people: t("theme.search.typePeople"),
		articles: t("theme.search.typeArticles"),
		notes: t("theme.search.typeNotes"),
	})[type];

const Chip = component$<{
	label: string;
	active: boolean;
	chip: string;
	onToggle$: () => void;
}>(({ label, active, chip, onToggle$ }) => (
	<button
		type="button"
		aria-pressed={active}
		onClick$={onToggle$}
		data-chip={chip}
		class={[
			"inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-sm",
			active
				? "border-border-strong bg-bg-muted text-text-heading"
				: "border-border-strong text-text-secondary hover:border-primary hover:text-primary",
		]}
	>
		{label}
		{active && (
			<span aria-hidden="true" class="text-xs text-text-muted">
				⊗
			</span>
		)}
	</button>
));

/**
 * The search of the navigation (#149): the search icon opens an overlay with the query, the
 * "What are you looking for?" chips (types, and facets of people such as university or year)
 * and suggestions while typing, with "View all results". Without JavaScript the icon opens
 * the search page.
 */
export const NavSearch = component$(() => {
	const s = useSearchSuggestions();
	const input = useSignal<HTMLInputElement>();

	useTask$(({ track }) => {
		if (track(() => s.open.value)) setTimeout(() => input.value?.focus(), 0);
	});

	const close = $(() => {
		s.open.value = false;
	});
	const pickType = $((type: Exclude<SearchType, "all">) => {
		s.facet.value = null;
		s.type.value = s.type.value === type ? "all" : type;
	});
	const pickFacet = $((param: string) => {
		s.facet.value = s.facet.value === param ? null : param;
		s.type.value = "all";
	});

	const result = s.suggestions.value;
	const typed = s.query.value.trim();
	const searched = typed.length >= s.minLength;
	const facetTitle = s.facets.value.find(
		(f) => f.param === s.facet.value,
	)?.title;

	return (
		<>
			<a
				href="/search"
				preventdefault:click
				onClick$={() => {
					s.open.value = true;
				}}
				aria-label={t("theme.navigation.search")}
				title={t("theme.navigation.search")}
				aria-haspopup="dialog"
				data-testid="nav-search"
				class="flex items-center justify-center w-10 h-10 rounded-md text-text-secondary hover:text-primary hover:bg-bg-muted transition-colors"
			>
				<SearchIcon />
			</a>
			{s.open.value && (
				<div
					class="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 px-4 pt-[12vh]"
					onClick$={(e, el) => {
						if (e.target === el) s.open.value = false;
					}}
					onKeyDown$={(e) => {
						if (e.key === "Escape") s.open.value = false;
					}}
					data-testid="search-overlay"
				>
					<div
						role="dialog"
						aria-modal="true"
						aria-label={t("theme.navSearch.label")}
						class="w-full max-w-[634px] overflow-hidden rounded-lg bg-white text-left shadow-xl"
					>
						<search class="flex items-center gap-3 border-b border-border px-5 py-3">
							<SearchIcon size="h-4 w-4 shrink-0 text-text" />
							<form method="get" action="/search" class="min-w-0 flex-1">
								{s.type.value !== "all" && (
									<input type="hidden" name="type" value={s.type.value} />
								)}
								<label for="nav-search-input" class="sr-only">
									{t("theme.navSearch.label")}
								</label>
								<input
									ref={input}
									id="nav-search-input"
									type="text"
									enterKeyHint="search"
									name="q"
									autocomplete="off"
									maxLength={200}
									placeholder={t("theme.navSearch.placeholder")}
									value={s.query.value}
									onInput$={(_, el) => {
										s.query.value = el.value;
									}}
									class="w-full bg-transparent py-1 text-text focus:outline-none"
									data-testid="nav-search-input"
								/>
							</form>
							<button
								type="button"
								onClick$={close}
								aria-label={t("theme.navSearch.close")}
								class="text-text-secondary hover:text-text"
								data-testid="search-overlay-close"
							>
								<span aria-hidden="true" class="text-xl leading-none">
									×
								</span>
							</button>
						</search>

						{(s.types.value.length > 0 || s.facets.value.length > 0) && (
							<div
								class="border-b border-border px-5 py-4"
								data-testid="search-overlay-chips"
							>
								<p class="mb-2 text-sm text-text-heading">
									{t("theme.navSearch.lookingFor")}
								</p>
								<div class="flex flex-wrap gap-2">
									{s.types.value.map((type) => (
										<Chip
											key={type}
											chip={type}
											label={typeLabel(type)}
											active={s.type.value === type}
											onToggle$={() => pickType(type)}
										/>
									))}
									{s.facets.value.map((f) => (
										<Chip
											key={f.param}
											chip={f.param}
											label={f.title}
											active={s.facet.value === f.param}
											onToggle$={() => pickFacet(f.param)}
										/>
									))}
								</div>
							</div>
						)}

						<div
							class="max-h-[50vh] overflow-y-auto px-5 py-4"
							data-testid="nav-search-suggestions"
						>
							{s.facet.value ? (
								<section>
									<h2 class="mb-2 text-sm text-text-heading">{facetTitle}</h2>
									{result && result.values.length > 0 ? (
										<ul>
											{result.values.map((v) => (
												<li key={v.url}>
													<a
														href={v.url}
														class="flex justify-between gap-4 py-2 text-sm text-text hover:text-primary"
														data-testid="nav-search-value"
													>
														<span>{v.label}</span>
														{v.count !== undefined && (
															<span class="text-text-muted">
																{t("theme.navSearch.members", {
																	count: v.count,
																})}
															</span>
														)}
													</a>
												</li>
											))}
										</ul>
									) : (
										<p class="text-sm text-text-muted">
											{t("theme.navSearch.nothing")}
										</p>
									)}
								</section>
							) : !searched ? (
								s.recent.value.length > 0 ? (
									<section data-testid="nav-search-recent">
										<h2 class="mb-2 text-sm text-text-heading">
											{t("theme.navSearch.recent")}
										</h2>
										<ul>
											{s.recent.value.map((p) => (
												<li key={p.id}>
													<PersonRow person={p} />
												</li>
											))}
										</ul>
									</section>
								) : (
									<p class="text-sm text-text-muted">
										{t("theme.navSearch.hint")}
									</p>
								)
							) : result && result.query === typed ? (
								result.people.length === 0 && result.items.length === 0 ? (
									<p class="text-sm text-text-muted">
										{t("theme.navSearch.nothing")}
									</p>
								) : (
									<>
										{result.people.length > 0 && (
											<section>
												<h2 class="mb-2 text-sm text-text-heading">
													{t("theme.search.typePeople")}
												</h2>
												<ul>
													{result.people.map((p) => (
														<li key={p.id}>
															<PersonRow
																person={p}
																onOpen$={() => s.remember(p)}
															/>
														</li>
													))}
												</ul>
											</section>
										)}
										{result.items.length > 0 && (
											<section class={result.people.length ? "mt-4" : ""}>
												<h2 class="mb-2 text-sm text-text-heading">
													{t("theme.navSearch.content")}
												</h2>
												<ul>
													{result.items.map((item) => (
														<li key={item.url}>
															<a
																href={item.url}
																class="block py-2 text-sm hover:text-primary"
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
											</section>
										)}
									</>
								)
							) : null}
						</div>

						{searched && !s.facet.value && result && (
							<a
								href={result.allUrl}
								class="block border-t border-border py-3 text-center text-sm text-text-heading hover:text-primary"
								data-testid="nav-search-all"
							>
								{t("theme.navSearch.viewAll")}
							</a>
						)}
					</div>
				</div>
			)}
		</>
	);
});

/** A person in the overlay: picture, name (matches marked), role and place. */
const PersonRow = component$<{
	person: {
		id: string;
		name: { text: string; match?: true }[];
		line: string;
		pictureUrl: string | null;
		url: string;
	};
	onOpen$?: () => Promise<void> | void;
}>(({ person, onOpen$ }) => (
	<a
		href={person.url}
		preventdefault:click={!!onOpen$}
		onClick$={async () => {
			if (!onOpen$) return;
			// Remembered before leaving the page (the default would leave first).
			await onOpen$();
			window.location.assign(person.url);
		}}
		class="flex items-center gap-3 py-2 hover:text-primary"
		data-testid="nav-search-person"
	>
		{person.pictureUrl ? (
			<img
				src={person.pictureUrl}
				alt=""
				width={36}
				height={36}
				class="h-9 w-9 shrink-0 rounded-full object-cover"
			/>
		) : (
			<span class="h-9 w-9 shrink-0 rounded-full bg-border" />
		)}
		<span class="min-w-0">
			<span class="block truncate text-sm font-semibold text-text-heading">
				<Marked segments={person.name} />
			</span>
			{person.line && (
				<span class="block truncate text-sm text-text-muted">
					{person.line}
				</span>
			)}
		</span>
	</a>
));
