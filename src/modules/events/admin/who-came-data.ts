import type { RequestEventLoader } from "@qwik.dev/router";
import { attendanceService } from "../services/attendance";
import { requireAdminEvent } from "./event-guards";

/** Server-only: import from route loaders only, never from components. */
export async function loadAdminWhoCame(event: RequestEventLoader) {
	const { event: target } = await requireAdminEvent(event);
	const people = await attendanceService.signedUp(target.id);
	return {
		event: { id: target.id, title: target.title },
		people: people.map((p) => ({
			key: p.key,
			name: p.name,
			hasAccount: !!p.userId,
			hasTicket: p.hasTicket,
			cameVia: p.cameVia,
		})),
		came: people.filter((p) => p.cameVia).length,
	};
}

export type AdminWhoCameData = Awaited<ReturnType<typeof loadAdminWhoCame>>;
