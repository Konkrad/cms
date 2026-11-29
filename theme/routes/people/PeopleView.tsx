import { component$ } from "@qwik.dev/core";
import { t } from "~/contracts/i18n";
import type { PeopleViewData } from "~/contracts/people";

/** Themed people search: name and filters (a plain GET form) and the people found. */
export const PeopleView = component$<{ data: PeopleViewData }>(({ data }) =>
	!data.allowed ? (
		<div class="max-w-3xl mx-auto px-4 py-16" data-layout="people">
			<h1 class="font-semibold text-[36px] leading-[1.1] text-text-heading mb-4">
				{t("theme.people.title")}
			</h1>
			<p class="text-text-secondary" data-testid="people-members-only">
				{t("theme.people.membersOnly")}
			</p>
		</div>
	) : (
		<div class="max-w-6xl mx-auto px-4 py-12" data-layout="people">
			<h1 class="font-semibold text-[36px] md:text-[44px] leading-[1.1] text-text-heading mb-6">
				{t("theme.people.title")}
			</h1>
			<search class="block mb-10">
				<form
					method="get"
					action={data.action}
					class="flex flex-col md:flex-row md:items-end gap-4"
				>
					<div class="flex-1">
						<label
							for="people-name"
							class="block text-sm font-medium text-text-secondary mb-1"
						>
							{t("theme.people.name")}
						</label>
						<input
							id="people-name"
							type="search"
							name="name"
							value={data.name}
							maxLength={100}
							placeholder={t("theme.people.namePlaceholder")}
							class="w-full px-4 py-3 border border-border-strong bg-surface text-text focus:outline-none focus:border-primary"
							data-testid="people-name"
						/>
					</div>
					{data.filters.map((filter) => (
						<div key={filter.id} class="md:w-64">
							<label
								for={`people-${filter.id}`}
								class="block text-sm font-medium text-text-secondary mb-1"
							>
								{filter.label}
							</label>
							<select
								id={`people-${filter.id}`}
								name={filter.id}
								class="w-full px-4 py-3 border border-border-strong bg-surface text-text"
								data-testid={`people-filter-${filter.id}`}
							>
								<option value="">{t("theme.people.any")}</option>
								{filter.options.map((o) => (
									<option
										key={o.value}
										value={o.value}
										selected={o.value === filter.selected}
									>
										{o.label}
									</option>
								))}
							</select>
						</div>
					))}
					<button
						type="submit"
						class="px-6 py-3 bg-primary text-white font-medium hover:opacity-90"
					>
						{t("theme.people.submit")}
					</button>
				</form>
			</search>

			{!data.searched && (
				<p class="text-text-muted">
					{t("theme.people.hint", { min: data.nameMinLength })}
				</p>
			)}
			{data.searched && data.people.length === 0 && (
				<p class="text-text-muted" data-testid="people-empty">
					{t("theme.people.noResults")}
				</p>
			)}
			{data.people.length > 0 && (
				<ul
					class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
					data-testid="people-results"
				>
					{data.people.map((person) => (
						<li key={person.id}>
							<a
								href={person.profileUrl}
								class="flex items-center gap-3 p-4 border border-border bg-surface hover:border-primary"
							>
								{person.avatarUrl ? (
									<img
										src={person.avatarUrl}
										alt=""
										width={40}
										height={40}
										class="w-10 h-10 rounded-full object-cover"
									/>
								) : (
									<span class="w-10 h-10 rounded-full bg-border flex items-center justify-center text-text-muted font-semibold">
										{person.displayName.charAt(0).toUpperCase()}
									</span>
								)}
								<span class="font-medium text-text-heading">
									{person.displayName}
								</span>
							</a>
						</li>
					))}
				</ul>
			)}
		</div>
	),
);
