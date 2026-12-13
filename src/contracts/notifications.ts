/**
 * Core → theme contract for the viewer's own notifications on `/profile`: settings, "Updates"
 * and "To do".
 */
import type {
	useMarkAllUpdatesRead,
	useSetNotificationPreference,
} from "~/routes/profile";

/** One optional notification on one channel, as the viewer's own settings. */
export interface NotificationSetting {
	notificationId: string;
	channel: string;
	label: string;
	description: string | null;
	enabled: boolean;
}

export type SetNotificationPreferenceAction = ReturnType<
	typeof useSetNotificationPreference
>;

/** One of the viewer's "Updates": an in-site copy of a notification sent to them. */
export interface PersonalUpdate {
	id: string;
	text: string;
	/** Opens it and marks it read (`/profile/updates/<id>`). */
	href: string;
	createdAt: string;
	unread: boolean;
}

/** One entry of the viewer's "To do": something waiting for them, worked out when shown. */
export interface PersonalTodo {
	/** `<module or core area>.<name>[:<item id>]`, unique in the list. */
	id: string;
	label: string;
	href: string;
	/** Past its deadline (shown as overdue). */
	overdue?: boolean;
}

export type MarkAllUpdatesReadAction = ReturnType<typeof useMarkAllUpdatesRead>;
