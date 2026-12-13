import type { PersonalTodo } from "~/contracts/notifications";
import { t } from "~/core/i18n";
import { pendingReviewCount } from "~/core/reviews/reviews";
import type { AdminTodo, AdminTodoContext } from "~/core/router/modules";
import { adminUrl } from "~/core/router/scope-path";
import { listManagedScopes, REVIEW_ACCESS } from "~/core/scopes/access";
import { activeModules } from "./manifests";

/**
 * The active modules' entries for a scope's "To do" list on the admin Overview (`adminTodos` in
 * the manifest), in module order. Server-only.
 */
export async function moduleAdminTodos(
	ctx: AdminTodoContext,
): Promise<AdminTodo[]> {
	const lists = await Promise.all(
		activeModules.map((m) => m.adminTodos?.(ctx) ?? Promise.resolve([])),
	);
	return lists.flat();
}

/**
 * Submissions the user can decide, one entry per review queue they reach: the topmost scopes
 * where they hold a reviewing role (a queue includes every scope below it).
 */
async function reviewTodos(user: { id: string }): Promise<PersonalTodo[]> {
	const scopes = await listManagedScopes(user, REVIEW_ACCESS);
	// Paths end with "/" (the root is "/"), so a scope below another starts with its path.
	const top = scopes.filter(
		(s) =>
			!scopes.some(
				(other) => other.id !== s.id && s.path.startsWith(other.path),
			),
	);
	const counts = await Promise.all(top.map((s) => pendingReviewCount(user, s)));
	return top.flatMap((scope, i) =>
		counts[i] > 0
			? [
					{
						id: `reviews.waiting:${scope.id}`,
						label: t("core.todos.reviewsWaiting", {
							count: counts[i],
							scope: scope.name,
						}),
						href: adminUrl(scope.path, "reviews"),
					},
				]
			: [],
	);
}

/** Everything waiting for the user: reviews they can decide, then the active modules' entries. */
export async function personalTodos(user: {
	id: string;
}): Promise<PersonalTodo[]> {
	const lists = await Promise.all([
		reviewTodos(user),
		...activeModules.map((m) => m.userTodos?.(user) ?? Promise.resolve([])),
	]);
	return lists.flat();
}
