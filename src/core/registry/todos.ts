import type { AdminTodo, AdminTodoContext } from "~/core/router/modules";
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
