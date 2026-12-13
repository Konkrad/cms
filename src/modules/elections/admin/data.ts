import type { RequestEventLoader } from "@qwik.dev/router";
import {
	getDescendants,
	getSubtreeIds,
	itemUrl,
	requireModuleAdmin,
	requireWithinScope,
	t,
	toPublicUser,
} from "~/core";
import { PAGE_SIZE } from "~/core/ui";
import { electionsService } from "../service";

/** Server-only: import from route loaders only, never from components. */

const ELECTIONS = { module: "elections" } as const;

export async function loadAdminElections(event: RequestEventLoader) {
	const { scope, isRoot, adminBase } = await requireModuleAdmin(
		event,
		ELECTIONS,
	);

	const search = event.url.searchParams.get("search")?.trim() ?? "";
	const page = Math.max(
		1,
		parseInt(event.url.searchParams.get("page") ?? "1", 10) || 1,
	);

	const chapter = event.url.searchParams.get("chapter") ?? "";
	// The root lists every cycle; other scopes their own and their subtree's.
	const all = await electionsService.getCycles(
		isRoot ? null : await getSubtreeIds(scope.id),
	);
	// Which chapter runs each election, as the reviews queue shows it.
	const below = await getDescendants(scope.id);
	const names = new Map([scope, ...below].map((s) => [s.id, s.name] as const));
	// The root is "Organisation" everywhere in the admin, whatever the site calls it.
	if (isRoot) names.set(scope.id, t("elections.admin.list.organisation"));
	const filtered = all
		.filter(
			(c) => !search || c.title.toLowerCase().includes(search.toLowerCase()),
		)
		.filter((c) => !chapter || c.scopeId === chapter);

	const total = filtered.length;
	const cycles = filtered
		.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
		.map((c) => ({ ...c, chapterName: names.get(c.scopeId) ?? "" }));
	// The chapter filter offers the chapters that have elections; none without chapters below.
	const chapters = below.length
		? [...new Set(all.map((c) => c.scopeId))]
				.map((id) => ({ id, name: names.get(id) ?? "" }))
				.sort((a, b) => a.name.localeCompare(b.name))
		: null;

	return {
		cycles,
		total,
		page,
		pageSize: PAGE_SIZE,
		search,
		chapter,
		chapters,
		adminBase,
	};
}

/** Guard for the create-cycle form, which loads no data. */
export async function guardNewElection(event: RequestEventLoader) {
	const { adminBase } = await requireModuleAdmin(event, ELECTIONS);
	return { adminBase };
}

/** A cycle of the URL scope's subtree (404 otherwise). */
async function loadScopedCycle(event: RequestEventLoader) {
	const access = await requireModuleAdmin(event, ELECTIONS);
	const cycle = await electionsService.getCycleById(event.params.id);
	await requireWithinScope(event, access.scope, cycle);
	return { cycle: cycle!, adminBase: access.adminBase };
}

export async function loadAdminCycle(event: RequestEventLoader) {
	const { cycle, adminBase } = await loadScopedCycle(event);
	const applications = await electionsService.getApplicationsByCycle(cycle.id);
	return {
		cycle,
		adminBase,
		// Its public page (admins see drafts there too), to open or to copy into a note.
		publicUrl: await itemUrl("elections:cycle", cycle),
		// The admin table shows the applicant's name only; keep the rest of the users row server-side.
		applications: applications.map(({ user, ...app }) => ({
			...app,
			user: toPublicUser(user),
		})),
	};
}

export type AdminElectionsData = Awaited<ReturnType<typeof loadAdminElections>>;
export type AdminNewElectionData = Awaited<ReturnType<typeof guardNewElection>>;
export type AdminCycleData = Awaited<ReturnType<typeof loadAdminCycle>>;
