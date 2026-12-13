import { routeAction$ } from "@qwik.dev/router";
import { requireAuth } from "~/core/auth/server-auth";
import { userUpdatesService } from "~/core/notifications/user-updates.service";

/**
 * Marks all of the logged-in user's updates as read ("Updates" on the profile). Re-export it
 * from the route via a RELATIVE path (see useUpdateName.ts for the production-build reason).
 */
export const useMarkAllUpdatesRead = routeAction$(async (_, event) => {
	const user = await requireAuth(event);
	await userUpdatesService.markAllRead(user.id);
	return { success: true };
});
