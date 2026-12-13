import type {
	MyThing,
	MyThingsData,
	MyThingsFilter,
} from "~/contracts/notifications";
import { t } from "~/core/i18n";
import { listUpdates } from "~/core/notifications/updates";
import { userUpdatesService } from "~/core/notifications/user-updates.service";
import { activeModules } from "./manifests";
import { personalTodos } from "./todos";

/** Cards per page of "My things". */
export const THINGS_PER_PAGE = 20;
/** How many updates are matched to cards (older ones only show through their card's history). */
const UPDATES_MATCHED = 200;

export const MY_THINGS_FILTERS: readonly MyThingsFilter[] = [
	"all",
	"action",
	"current",
	"past",
];

/** Needs action first (overdue first), then current soonest first, then past newest first. */
function compare(a: MyThing, b: MyThing): number {
	const rank = (x: MyThing) =>
		x.action ? (x.action.overdue ? 0 : 1) : x.when === "current" ? 2 : 3;
	const ra = rank(a);
	const rb = rank(b);
	if (ra !== rb) return ra - rb;
	const da = a.date ?? "";
	const db = b.date ?? "";
	if (ra === 2) return (da || "9999").localeCompare(db || "9999");
	return db.localeCompare(da);
}

const matches = (thing: MyThing, filter: MyThingsFilter) =>
	filter === "all" ||
	(filter === "action" ? !!thing.action : thing.when === filter);

/**
 * Everything that is the user's own, as one list of cards ("My things" on their profile): the
 * active modules' cards, each with its to-do and latest update; to-dos and updates that belong
 * to no card become cards of their own. Server-only.
 */
export async function myThings(
	user: { id: string },
	filter: MyThingsFilter,
	page: number,
): Promise<MyThingsData> {
	const [moduleCards, todos, updates, unreadUpdates] = await Promise.all([
		Promise.all(
			activeModules.map((m) => m.userThings?.(user) ?? Promise.resolve([])),
		).then((lists) => lists.flat()),
		personalTodos(user),
		listUpdates(user.id, UPDATES_MATCHED),
		userUpdatesService.unreadCount(user.id),
	]);
	const things: MyThing[] = moduleCards.map((card) => ({ ...card }));
	const byRef = new Map(things.map((thing) => [thing.ref, thing]));

	for (const todo of todos) {
		const action = {
			label: todo.label,
			href: todo.href,
			overdue: !!todo.overdue,
		};
		const card = todo.ref ? byRef.get(todo.ref) : undefined;
		if (card) {
			// One action per card: the overdue one wins.
			if (!card.action || (action.overdue && !card.action.overdue))
				card.action = action;
			card.when = "current";
		} else {
			things.push({
				ref: todo.id,
				kind: t("core.things.toDo"),
				title: todo.label,
				href: todo.href,
				date: null,
				when: "current",
				status: null,
				tone: "waiting",
				facts: [],
				action: { ...action, label: t("core.things.open") },
			});
		}
	}

	// Updates come newest first: the first one per card is its latest.
	for (const update of updates) {
		const entry = {
			text: update.text,
			createdAt: update.createdAt,
			unread: update.unread,
			href: update.href,
		};
		const card = update.ref ? byRef.get(update.ref) : undefined;
		if (card) {
			if (!card.update) card.update = entry;
		} else {
			things.push({
				ref: `core:update:${update.id}`,
				kind: t("core.things.update"),
				title: update.text,
				href: update.href,
				date: update.createdAt,
				when: "past",
				status: null,
				tone: "neutral",
				facts: [],
				update: entry,
			});
		}
	}

	things.sort(compare);
	const counts = Object.fromEntries(
		MY_THINGS_FILTERS.map((f) => [
			f,
			things.filter((thing) => matches(thing, f)).length,
		]),
	) as Record<MyThingsFilter, number>;
	const shown = things.filter((thing) => matches(thing, filter));
	const totalPages = Math.max(1, Math.ceil(shown.length / THINGS_PER_PAGE));
	const current = Math.min(Math.max(1, page), totalPages);
	return {
		filter,
		counts,
		things: shown.slice(
			(current - 1) * THINGS_PER_PAGE,
			current * THINGS_PER_PAGE,
		),
		page: current,
		totalPages,
		unreadUpdates,
	};
}
