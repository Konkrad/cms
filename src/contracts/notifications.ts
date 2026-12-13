/**
 * Core → theme contract for the viewer's own notifications on `/profile`: settings, "Updates"
 * and "To do".
 */
import type { useMarkAllUpdatesRead } from "~/routes/profile";
import type { useSetNotificationPreference } from "~/routes/profile/settings";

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
	/** The thing it is about, when it is about one. */
	ref?: string;
}

/** One entry of the viewer's "To do": something waiting for them, worked out when shown. */
export interface PersonalTodo {
	/** `<module or core area>.<name>[:<item id>]`, unique in the list. */
	id: string;
	label: string;
	href: string;
	/** Past its deadline (shown as overdue). */
	overdue?: boolean;
	/** The thing it is about (`<module>:<type>:<id>`): shown on that thing's card. */
	ref?: string;
}

/** Whether a thing is still going on (upcoming, running, waiting) or over, for the filters. */
export type MyThingWhen = "current" | "past";

/** How a card's status reads. */
export type MyThingTone = "neutral" | "waiting" | "good" | "bad";

/**
 * One card of "My things" on the viewer's profile: something that is theirs (an event they
 * organise or go to, a ticket, a job listing, an application), with what waits for them and
 * the latest update about it. Built in core from the modules' entries.
 */
export interface MyThing {
	/** `<module>:<type>:<id>`, also the card's test id. */
	ref: string;
	/** What it is: "Event", "Job listing". */
	kind: string;
	title: string;
	href: string;
	/** Start date, deadline or when it was created (ISO), shown and used for the order. */
	date: string | null;
	when: MyThingWhen;
	status: string | null;
	tone: MyThingTone;
	/** Short facts about the viewer's part: "You organise", "You have 2 tickets". */
	facts: string[];
	/** A second link, e.g. to the tickets. */
	extraLink?: { label: string; href: string };
	/** Filled in by core from the viewer's to-dos. */
	action?: { label: string; href: string; overdue: boolean };
	/** Filled in by core from the viewer's updates. */
	update?: { text: string; createdAt: string; unread: boolean; href: string };
}

/** Which cards "My things" shows (`?show=`). */
export type MyThingsFilter = "all" | "action" | "current" | "past";

/** The "My things" page. */
export interface MyThingsData {
	filter: MyThingsFilter;
	counts: Record<MyThingsFilter, number>;
	things: MyThing[];
	page: number;
	totalPages: number;
	unreadUpdates: number;
}

export type MarkAllUpdatesReadAction = ReturnType<typeof useMarkAllUpdatesRead>;
