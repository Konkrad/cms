import type { RequestHandler } from "@qwik.dev/router";
import { requireAuth } from "~/core/auth/server-auth";
import { renderUpdate } from "~/core/notifications/updates";
import { userUpdatesService } from "~/core/notifications/user-updates.service";

/**
 * Opens one of the viewer's own updates: marks it read and redirects to where it leads now
 * (the item may have moved). Someone else's update, or one whose item is gone, answers 404.
 */
export const onGet: RequestHandler = async (event) => {
	const user = await requireAuth(event);
	const row = await userUpdatesService.getOwn(user.id, event.params.id);
	if (!row) throw event.error(404, "Not found");
	await userUpdatesService.markRead(user.id, row.id);
	const entry = await renderUpdate(row);
	if (!entry) throw event.error(404, "Not found");
	throw event.redirect(302, entry.href);
};
