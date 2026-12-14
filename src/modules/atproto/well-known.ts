import type { RequestEvent } from "@qwik.dev/router";
import { requireActiveModule } from "~/core";
import { publicationUri } from "./sync";

/**
 * `/.well-known/site.standard.publication`: the publication's `at://` URI as plain text, so
 * readers can verify that the record belongs to this site (standard.site verification).
 */
export async function handlePublicationWellKnown(
	event: RequestEvent,
): Promise<void> {
	requireActiveModule(event, "atproto");
	const uri = await publicationUri();
	if (!uri) throw event.error(404, "Not published");
	event.headers.set("Cache-Control", "public, max-age=300");
	event.headers.set("Content-Type", "text/plain; charset=utf-8");
	event.send(200, uri);
}
