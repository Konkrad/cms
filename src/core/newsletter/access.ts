import type { RequestEvent } from "~/core/auth/server-auth";
import { ADMIN_ACCESS, requireScopeRole } from "~/core/scopes/access";

/**
 * The newsletter belongs to the organisation (#40): its managers (admins, moderators,
 * representatives of the root) design and send it; chapters have none. 404 elsewhere.
 */
export async function requireNewsletterAdmin(event: RequestEvent) {
	const access = await requireScopeRole(event, ADMIN_ACCESS);
	if (access.scope.parentId !== null) throw event.error(404, "Not found");
	return access;
}
