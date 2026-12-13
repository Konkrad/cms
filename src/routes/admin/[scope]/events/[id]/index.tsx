import type { RequestHandler } from "@qwik.dev/router";

/** An event's admin opens on its Overview tab, which checks access itself. */
export const onGet: RequestHandler = ({ redirect, url }) => {
	throw redirect(302, `${url.pathname.replace(/\/$/, "")}/overview`);
};
