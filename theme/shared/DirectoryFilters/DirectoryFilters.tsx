import { component$ } from "@qwik.dev/core";
import type { DirectoryFilterData } from "~/contracts/directory";
import { t } from "~/contracts/i18n";

/**
 * The member directory's filters (#148) as drop-downs inside the caller's GET form: one per
 * key of the profiles (programme, university…), country, city and the modules' filters. The
 * options are what the server found for this viewer.
 */
export const DirectoryFilters = component$<{ filters: DirectoryFilterData[] }>(
	({ filters }) => (
		<div
			class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
			data-testid="directory-filters"
		>
			{filters.map((f) => {
				const id = `filter-${f.param.replace(/[^a-z0-9]+/gi, "-")}`;
				return (
					<div key={f.param} class="flex flex-col gap-1">
						<label for={id} class="text-sm font-medium text-text-secondary">
							{f.title}
						</label>
						<select
							id={id}
							name={f.param}
							class="w-full border border-border-strong bg-surface px-3 py-2 text-text"
							data-filter={f.param}
						>
							<option value="">{t("theme.directory.any")}</option>
							{f.options.map((o) => (
								<option
									key={o.value}
									value={o.value}
									selected={f.selected.includes(o.value)}
								>
									{o.count === undefined
										? o.label
										: t("theme.directory.optionWithCount", {
												label: o.label,
												count: o.count,
											})}
								</option>
							))}
						</select>
					</div>
				);
			})}
		</div>
	),
);
