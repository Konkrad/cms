import { component$ } from "@qwik.dev/core";
import type { DirectoryViewData } from "~/contracts/directory";
import { t } from "~/contracts/i18n";
import { DirectoryFilters } from "~theme/shared/DirectoryFilters/DirectoryFilters";
import { PeopleGrid } from "~theme/shared/PeopleGrid/PeopleGrid";

/** Themed member directory (#148): a plain GET form of filters and the members found. */
export const DirectoryView = component$<{ data: DirectoryViewData }>(
	({ data }) => {
		if (!data.allowed)
			return (
				<div
					class="max-w-3xl mx-auto px-4 py-12"
					data-testid="directory-members-only"
				>
					<h1 class="font-semibold text-[36px] leading-[1.1] text-text-heading mb-4">
						{t("theme.directory.title")}
					</h1>
					<p class="text-text-secondary">{t("theme.directory.membersOnly")}</p>
				</div>
			);
		return (
			<div class="max-w-6xl mx-auto px-4 py-12" data-layout="directory">
				<h1 class="font-semibold text-[36px] md:text-[44px] leading-[1.1] text-text-heading mb-2">
					{data.scopeName
						? t("theme.directory.titleIn", { scope: data.scopeName })
						: t("theme.directory.title")}
				</h1>
				<p class="text-text-secondary mb-6">{t("theme.directory.intro")}</p>
				<form
					method="get"
					action={data.action}
					class="mb-10 space-y-4"
					data-testid="directory-form"
				>
					<div class="flex gap-2">
						<label for="directory-name" class="sr-only">
							{t("theme.directory.name")}
						</label>
						<input
							id="directory-name"
							type="search"
							name="q"
							value={data.name}
							maxLength={100}
							placeholder={t("theme.directory.namePlaceholder")}
							class="flex-1 min-w-0 px-4 py-3 border border-border-strong bg-surface text-text focus:outline-none focus:border-primary"
						/>
						<button
							type="submit"
							class="px-6 py-3 bg-primary text-white font-medium hover:opacity-90"
							data-testid="directory-submit"
						>
							{t("theme.directory.find")}
						</button>
					</div>
					<DirectoryFilters filters={data.filters} />
				</form>

				{!data.searched ? (
					<p class="text-text-muted" data-testid="directory-pick">
						{t("theme.directory.pickCriterion", { min: data.minName })}
					</p>
				) : data.people.length === 0 ? (
					<p class="text-text-muted" data-testid="directory-empty">
						{t("theme.directory.noResults")}
					</p>
				) : (
					<div data-testid="directory-results">
						<p class="text-sm text-text-secondary mb-4">
							{t("theme.directory.found", { count: data.total })}
						</p>
						<PeopleGrid people={data.people} highlight={data.name} />
						{(data.prevHref || data.nextHref) && (
							<nav class="mt-6 flex items-center justify-between text-sm">
								{data.prevHref ? (
									<a href={data.prevHref} class="text-primary hover:underline">
										{t("theme.directory.previous")}
									</a>
								) : (
									<span />
								)}
								<span class="text-text-muted">
									{t("theme.directory.pageOf", {
										page: data.page,
										pages: data.pageCount,
									})}
								</span>
								{data.nextHref ? (
									<a href={data.nextHref} class="text-primary hover:underline">
										{t("theme.directory.next")}
									</a>
								) : (
									<span />
								)}
							</nav>
						)}
					</div>
				)}
			</div>
		);
	},
);
