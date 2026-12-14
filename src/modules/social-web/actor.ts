import type { RequestEvent } from "@qwik.dev/router";
import { requireActiveModule } from "~/core";
import { socialFederation } from "./federation";
import { MODULE_ID, siteBase } from "./urls";

/**
 * Every request Fedify answers (#7): WebFinger, the actor, its inbox and the shared inbox,
 * the followers collection. Public on purpose: reads show public data only, and inbox writes
 * are authorized by the sending server's HTTP signature, which Fedify checks. 404 while the
 * module is inactive. `wellKnownPath` restores the path `/.well-known/*` requests had before
 * `rewriteWellKnown` sent them here.
 */
export async function handleFederationRequest(
	event: RequestEvent,
	wellKnownPath?: string,
): Promise<void> {
	requireActiveModule(event, MODULE_ID);
	const url = new URL(event.url);
	if (wellKnownPath) url.pathname = wellKnownPath;
	const { method, headers } = event.request;
	const body =
		method === "GET" || method === "HEAD"
			? undefined
			: await event.request.arrayBuffer();
	const request = new Request(url, { method, headers, body });
	const response = await socialFederation().federation.fetch(request, {
		contextData: undefined,
		// A browser opening the account goes to the site.
		onNotAcceptable: async () =>
			new Response(null, {
				status: 303,
				headers: { Location: `${siteBase()}/`, Vary: "Accept" },
			}),
		onNotFound: async () => new Response("Not found", { status: 404 }),
	});
	event.send(response);
}
