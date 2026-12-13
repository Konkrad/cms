import type { PersonalUpdate } from "~/contracts/notifications";
import { userUpdatesService } from "~/core/notifications/user-updates.service";

/** How many updates the profile shows. */
export const UPDATES_SHOWN = 20;

async function definition(id: string) {
	// Lazy: the registry imports every module manifest, which import ~/core.
	const { getNotificationDefinition } = await import(
		"~/core/registry/notifications"
	);
	return getNotificationDefinition(id);
}

/** Renders one stored update; null when its definition or its item is gone. */
export async function renderUpdate(row: {
	notificationId: string;
	data: Record<string, unknown>;
}) {
	const def = await definition(row.notificationId);
	return def?.site ? def.site(row.data) : null;
}

/** The user's newest updates, rendered now (entries whose item is gone are left out). */
export async function listUpdates(
	userId: string,
	limit = UPDATES_SHOWN,
): Promise<PersonalUpdate[]> {
	const rows = await userUpdatesService.listForUser(userId, limit);
	const rendered = await Promise.all(rows.map(renderUpdate));
	return rows.flatMap((row, i) => {
		const entry = rendered[i];
		return entry
			? [
					{
						id: row.id,
						text: entry.text,
						href: `/profile/updates/${row.id}`,
						createdAt: row.createdAt,
						unread: row.readAt === null,
						ref: entry.ref,
					},
				]
			: [];
	});
}
