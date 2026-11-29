import type { PeopleSearchAudience } from "~/core/router/modules";
import { activeModules } from "./manifests";

/** A filter of the people search as a page shows it. */
export interface PeopleFilterOptions {
	id: string;
	label: string;
	options: Array<{ value: string; label: string }>;
}

const filters = () => activeModules.flatMap((m) => m.peopleFilters ?? []);

/** The active modules' people filters with their values for this audience (empty ones left out). */
export async function peopleFilterOptions(
	audience: PeopleSearchAudience,
): Promise<PeopleFilterOptions[]> {
	const all = await Promise.all(
		filters().map(async (f) => ({
			id: f.id,
			label: f.label(),
			options: await f.options(audience),
		})),
	);
	return all.filter((f) => f.options.length > 0);
}

/**
 * The people matching every picked filter value (filter id → value), or null when none was
 * picked. Unknown filter ids match nobody.
 */
export async function peopleMatchingFilters(
	values: Readonly<Record<string, string>>,
	audience: PeopleSearchAudience,
): Promise<Set<string> | null> {
	const picked = Object.entries(values).filter(([, v]) => v);
	if (picked.length === 0) return null;
	const sets: Set<string>[] = [];
	for (const [id, value] of picked) {
		const filter = filters().find((f) => f.id === id);
		sets.push(
			new Set<string>(filter ? await filter.matching(value, audience) : []),
		);
	}
	const [first, ...rest] = sets;
	return new Set<string>(
		[...first].filter((x) => rest.every((set) => set.has(x))),
	);
}
