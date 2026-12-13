import { component$, Slot, useContextProvider } from "@qwik.dev/core";
import type { RequestHandler } from "@qwik.dev/router";
import { routeLoader$ } from "@qwik.dev/router";
import { BUTTON_SIZE } from "~/components/ui/Button/Button";
import { requireAuth } from "~/core/auth/server-auth";

export const onGet: RequestHandler = ({ cacheControl }) => {
	cacheControl({ noCache: true });
};

/** Any admin page needs a login; the `[scope]` layout and every handler check the scope role. */
export const useAdminAuth = routeLoader$(async (event) => {
	await requireAuth(event);
	return { ok: true };
});

export default component$(() => {
	// One button size across the admin (admin-ui skill): pages never pass `size`.
	useContextProvider(BUTTON_SIZE, "sm");
	return (
		// `.admin-shell` pins token VALUES so the (un-themeable) admin panel is
		// isolated from the active theme's brand colors. See src/global.css.
		<div class="admin-shell min-h-screen bg-gray-50">
			<div class="max-w-7xl mx-auto px-4 py-8">
				<Slot />
			</div>
		</div>
	);
});
