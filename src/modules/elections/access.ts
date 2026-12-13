import { canViewScope, getRootScope } from "~/core";

/**
 * Who an election is for: the organisation's elections are for everyone logged in; a chapter's
 * (or a country's) only for its members, members of the chapters below it and people with a
 * role on it or above. Others neither see it nor apply. A membership tier the election
 * requires is checked on top of this, when applying.
 */
export async function isElectionFor(
	user: { id: string } | null,
	cycle: { scopeId: string },
): Promise<boolean> {
	const root = await getRootScope();
	if (cycle.scopeId === root?.id) return !!user;
	return canViewScope(user, cycle.scopeId, "members");
}
