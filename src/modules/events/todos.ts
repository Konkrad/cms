import type { PersonalTodo } from "~/contracts/notifications";
import { adminUrl, forms, getScope, t } from "~/core";
import {
	DEBRIEF_PURPOSE,
	DEBRIEF_REMINDER_MS,
	isChapterEvent,
} from "./debrief";
import { applicationsService } from "./services/applications";
import { eventsService } from "./services/events";

/**
 * An organiser's "To do" (manifest `userTodos`): drafts to submit, applications to decide and
 * debriefs to fill in, for the events they organise. Server-only.
 */
export async function organiserTodos(user: {
	id: string;
}): Promise<PersonalTodo[]> {
	const now = new Date();
	const organised = await eventsService.listOrganisedOpen(user.id, now);
	if (organised.length === 0) return [];
	const [applications, debriefForm] = await Promise.all([
		applicationsService.countInReviewByEvent(
			organised.filter((e) => e.signupType === "application").map((e) => e.id),
		),
		forms.active(DEBRIEF_PURPOSE),
	]);
	const todos: PersonalTodo[] = [];
	for (const event of organised) {
		const scope = await getScope(event.scopeId);
		if (!scope) continue;
		const base = adminUrl(scope.path, `events/${event.id}`);
		const title = event.title;
		const ref = `events:event:${event.id}`;
		if (event.status === "draft") {
			todos.push({
				id: `events.submit:${event.id}`,
				label: t("events.todo.submitDraft", { title }),
				href: `${base}/overview#event-proposal`,
				ref,
			});
		}
		const waiting = applications.get(event.id) ?? 0;
		if (waiting > 0) {
			todos.push({
				id: `events.applications:${event.id}`,
				label: t("events.todo.applicationsToDecide", { count: waiting, title }),
				href: `${base}/people`,
				ref,
			});
		}
		// Asked for (the daily schedule asks only chapter events with a debrief form) and missing.
		if (
			event.debriefRequestedAt &&
			debriefForm &&
			(await isChapterEvent(event)) &&
			!(await forms.hasResult(`events:event:${event.id}`, DEBRIEF_PURPOSE))
		) {
			todos.push({
				id: `events.debrief:${event.id}`,
				label: t("events.todo.fillInDebrief", { title }),
				href: `${base}/overview#event-debrief`,
				ref,
				overdue:
					new Date(event.debriefRequestedAt).getTime() <
					now.getTime() - DEBRIEF_REMINDER_MS,
			});
		}
	}
	return todos;
}
