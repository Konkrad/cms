import type { PeopleViewData } from "~/contracts/people";
import { requireAuth } from "~/core/auth/server-auth";
import { membershipsService } from "~/core/memberships/memberships.service";
import { peopleFilterOptions } from "~/core/registry/people-filters";
import { definePage } from "~/core/router/pages";
import { buildProfileUrl } from "~/core/users/format";
import {
	PEOPLE_NAME_MIN_LENGTH,
	peopleSearchService,
} from "~/core/users/people-search.service";

/**
 * The people search of members (`/people`): login required, and a membership tier
 * (associated or full); others get a 403 page saying so. By name and by the filters modules
 * let members use (qualifications marked searchable by members). Public profiles only, and
 * no list without a criterion. Server-only; the view is `people-views.tsx`.
 */
export const peoplePage = definePage({
	id: "core.people",
	path: "/people",
	async load(event): Promise<PeopleViewData> {
		const user = await requireAuth(event as Parameters<typeof requireAuth>[0]);
		if (!(await membershipsService.hasTier(user.id, "associated"))) {
			event.status(403);
			return {
				allowed: false,
				action: event.url.pathname,
				name: "",
				nameMinLength: PEOPLE_NAME_MIN_LENGTH,
				filters: [],
				searched: false,
				people: [],
			};
		}
		const params = event.url.searchParams;
		const name = (params.get("name") ?? "").trim().slice(0, 100);
		const filters = await peopleFilterOptions("members");
		const picked = Object.fromEntries(
			filters.map((f) => {
				const value = params.get(f.id) ?? "";
				// Only values offered to members count.
				return [f.id, f.options.some((o) => o.value === value) ? value : ""];
			}),
		);
		const searched =
			name.length >= PEOPLE_NAME_MIN_LENGTH ||
			Object.values(picked).some(Boolean);
		const people = searched
			? await peopleSearchService.search({
					audience: "members",
					name,
					filters: picked,
				})
			: [];
		return {
			allowed: true,
			action: event.url.pathname,
			name,
			nameMinLength: PEOPLE_NAME_MIN_LENGTH,
			filters: filters.map((f) => ({ ...f, selected: picked[f.id] })),
			searched,
			people: people.map((p) => ({
				id: p.id,
				displayName: `${p.name} ${p.familyName}`.trim(),
				avatarUrl: p.profilePictureSmallUrl,
				profileUrl: buildProfileUrl(p),
			})),
		};
	},
});
