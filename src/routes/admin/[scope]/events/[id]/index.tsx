import type { RequestHandler } from "@qwik.dev/router";

/** An event's admin opens on its Summary tab, which checks access itself. */
export const onGet: RequestHandler = ({ redirect, url }) => {
	throw redirect(302, `${url.pathname.replace(/\/$/, "")}/review`);
};
