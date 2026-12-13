import { component$ } from "@qwik.dev/core";
import { Form, Link } from "@qwik.dev/router";
import { formatDate, t } from "~/contracts/i18n";
import type {
	MarkAllUpdatesReadAction,
	PersonalTodo,
	PersonalUpdate,
} from "~/contracts/notifications";

/**
 * The top of the viewer's own profile: what waits for them ("To do", worked out by core) and
 * what happened to their things ("Updates", in-site copies of their notifications).
 */
export const PersonalHome = component$<{
	todos: PersonalTodo[];
	updates: PersonalUpdate[];
	markAllReadAction?: MarkAllUpdatesReadAction;
}>(({ todos, updates, markAllReadAction }) => {
	const unread = updates.filter((u) => u.unread).length;
	return (
		<div class="grid gap-6 md:grid-cols-2">
			<section data-testid="personal-todos">
				<h2 class="text-xl font-semibold text-text mb-3">
					{t("theme.personalHome.todo")}
				</h2>
				{todos.length === 0 ? (
					<p class="text-sm text-text-muted">
						{t("theme.personalHome.nothingToDo")}
					</p>
				) : (
					<ul class="space-y-2">
						{todos.map((todo) => (
							<li key={todo.id}>
								<Link
									href={todo.href}
									data-testid="personal-todo"
									data-overdue={todo.overdue ? "true" : undefined}
									class={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm font-medium hover:bg-bg-muted ${
										todo.overdue
											? "border-warning-border bg-warning-bg text-warning"
											: "border-border text-text"
									}`}
								>
									<span>{todo.label}</span>
									{todo.overdue && (
										<span class="shrink-0 text-xs font-semibold uppercase">
											{t("theme.personalHome.overdue")}
										</span>
									)}
								</Link>
							</li>
						))}
					</ul>
				)}
			</section>

			<section data-testid="personal-updates">
				<div class="flex items-baseline justify-between gap-3 mb-3">
					<h2 class="text-xl font-semibold text-text">
						{t("theme.personalHome.updates")}
					</h2>
					{unread > 0 && markAllReadAction && (
						<Form action={markAllReadAction}>
							<button
								type="submit"
								class="text-sm text-primary hover:underline"
								data-testid="mark-updates-read"
							>
								{t("theme.personalHome.markAllRead")}
							</button>
						</Form>
					)}
				</div>
				{updates.length === 0 ? (
					<p class="text-sm text-text-muted">
						{t("theme.personalHome.noUpdates")}
					</p>
				) : (
					<ul class="divide-y divide-border rounded-lg border border-border">
						{updates.map((update) => (
							<li key={update.id}>
								<a
									href={update.href}
									data-testid="personal-update"
									data-unread={update.unread ? "true" : undefined}
									class="flex items-start gap-3 px-4 py-3 text-sm hover:bg-bg-muted"
								>
									<span
										aria-hidden="true"
										class={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
											update.unread ? "bg-primary" : "bg-transparent"
										}`}
									/>
									<span class="flex-1">
										<span
											class={
												update.unread
													? "font-semibold text-text"
													: "text-text-secondary"
											}
										>
											{update.text}
										</span>
										<span class="block text-xs text-text-muted">
											{formatDate(update.createdAt)}
										</span>
									</span>
								</a>
							</li>
						))}
					</ul>
				)}
			</section>
		</div>
	);
});
