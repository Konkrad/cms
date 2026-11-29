import { component$ } from "@qwik.dev/core";
import { Link, routeLoader$ } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { peopleFilterOptions } from "~/core/registry/people-filters";
import { adminUrl } from "~/core/router/scope-path";
import {
	ADMIN_ACCESS,
	listMembers,
	requireScopeRole,
} from "~/core/scopes/access";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { buildProfileUrl } from "~/core/users/format";
import {
	PEOPLE_NAME_MIN_LENGTH,
	peopleSearchService,
} from "~/core/users/people-search.service";

/** Query parameter of a sign-up form question. */
const answerParam = (name: string) => `a.${name}`;

/**
 * Find members of this scope (and the scopes below) by name, by any module filter (every
 * qualification) and by their answers to the sign-up form. For the scope's managers; the
 * answers are only matched here, the page shows public profiles.
 */
export const useFindMembers = routeLoader$(async (event) => {
	const { scope } = await requireScopeRole(event, ADMIN_ACCESS);
	const params = event.url.searchParams;
	const name = (params.get("name") ?? "").trim().slice(0, 100);
	const [filters, questions] = await Promise.all([
		peopleFilterOptions("managers"),
		peopleSearchService.answerFilters(),
	]);
	const pickedFilters = Object.fromEntries(
		filters.map((f) => [f.id, params.get(f.id) ?? ""]),
	);
	const pickedAnswers = Object.fromEntries(
		questions.map((q) => [
			q.name,
			(params.get(answerParam(q.name)) ?? "").trim().slice(0, 200),
		]),
	);
	const searched =
		name.length >= PEOPLE_NAME_MIN_LENGTH ||
		Object.values(pickedFilters).some(Boolean) ||
		Object.values(pickedAnswers).some(Boolean);
	// The root's members are everyone; below it, the members of this scope and its subtree.
	const within =
		scope.parentId === null
			? undefined
			: (await listMembers(scope.id, { includeDescendants: true })).map(
					(m) => m.id,
				);
	const people = searched
		? await peopleSearchService.search({
				audience: "managers",
				name,
				filters: pickedFilters,
				answers: pickedAnswers,
				within,
				limit: 200,
			})
		: [];
	return assertNoPrivateFields({
		action: `${adminUrl(scope.path)}/members/find`,
		membersUrl: `${adminUrl(scope.path)}/members`,
		scopeName: scope.name,
		name,
		searched,
		filters: filters.map((f) => ({ ...f, selected: pickedFilters[f.id] })),
		questions: questions.map((q) => ({
			...q,
			param: answerParam(q.name),
			selected: pickedAnswers[q.name],
		})),
		people: people.map((p) => ({
			id: p.id,
			name: `${p.name} ${p.familyName}`.trim(),
			profileUrl: buildProfileUrl(p),
		})),
	});
});

const fieldClass = "w-full rounded border border-gray-300 px-3 py-2 text-sm";

export default component$(() => {
	const data = useFindMembers();
	const d = data.value;
	return (
		<div class="space-y-6">
			<div class="flex items-center justify-between gap-4">
				<h2 class="text-2xl font-bold text-gray-800">
					{t("admin.members.find.title", { scopeName: d.scopeName })}
				</h2>
				<Link href={d.membersUrl} class="text-sm text-blue-600 hover:underline">
					{t("admin.members.find.back")}
				</Link>
			</div>
			<p class="text-sm text-gray-600">{t("admin.members.find.intro")}</p>

			<form
				method="get"
				action={d.action}
				class="bg-white rounded-lg shadow-sm p-6 grid gap-4 md:grid-cols-2"
			>
				<div>
					<label
						for="find-name"
						class="block text-sm font-medium text-gray-700 mb-1"
					>
						{t("admin.members.find.name")}
					</label>
					<input
						id="find-name"
						type="search"
						name="name"
						value={d.name}
						class={fieldClass}
						data-testid="find-name"
					/>
				</div>
				{d.filters.map((f) => (
					<div key={f.id}>
						<label
							for={`find-${f.id}`}
							class="block text-sm font-medium text-gray-700 mb-1"
						>
							{f.label}
						</label>
						<select
							id={`find-${f.id}`}
							name={f.id}
							class={fieldClass}
							data-testid={`find-filter-${f.id}`}
						>
							<option value="">{t("admin.members.find.any")}</option>
							{f.options.map((o) => (
								<option
									key={o.value}
									value={o.value}
									selected={o.value === f.selected}
								>
									{o.label}
								</option>
							))}
						</select>
					</div>
				))}
				{d.questions.length > 0 && (
					<details
						class="md:col-span-2"
						open={d.questions.some((q) => q.selected)}
						data-testid="find-answers"
					>
						<summary class="cursor-pointer pt-2 text-sm font-semibold text-gray-900">
							{t("admin.members.find.answers")}
						</summary>
						<div class="mt-4 grid gap-4 md:grid-cols-2">
							{d.questions.map((q) => (
								<div key={q.name}>
									<label
										for={`find-${q.param}`}
										class="block text-sm font-medium text-gray-700 mb-1"
									>
										{q.title}
									</label>
									{q.choices.length > 0 ? (
										<select
											id={`find-${q.param}`}
											name={q.param}
											class={fieldClass}
											data-testid={`find-answer-${q.name}`}
										>
											<option value="">{t("admin.members.find.any")}</option>
											{q.choices.map((c) => (
												<option
													key={c.value}
													value={c.value}
													selected={c.value === q.selected}
												>
													{c.label}
												</option>
											))}
										</select>
									) : (
										<input
											id={`find-${q.param}`}
											type="search"
											name={q.param}
											value={q.selected}
											placeholder={t("admin.members.find.contains")}
											class={fieldClass}
											data-testid={`find-answer-${q.name}`}
										/>
									)}
								</div>
							))}
						</div>
					</details>
				)}
				<div class="md:col-span-2">
					<button
						type="submit"
						class="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
					>
						{t("admin.members.find.submit")}
					</button>
				</div>
			</form>

			{d.searched && (
				<section class="bg-white rounded-lg shadow-sm p-6">
					<h3 class="text-sm font-semibold text-gray-700 mb-3">
						{t("admin.members.find.results", { count: d.people.length })}
					</h3>
					<ul class="divide-y divide-gray-100" data-testid="find-results">
						{d.people.map((p) => (
							<li key={p.id} class="py-2 text-sm">
								<a href={p.profileUrl} class="font-medium hover:underline">
									{p.name}
								</a>
							</li>
						))}
					</ul>
				</section>
			)}
		</div>
	);
});
