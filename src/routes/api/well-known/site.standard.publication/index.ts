import type { RequestHandler } from "@qwik.dev/router";
import { handlePublicationWellKnown } from "../../../../modules/atproto/well-known";

// `/.well-known/site.standard.publication`, rewritten here by `rewriteWellKnown` (Qwik never
// routes `/.well-known`): the atproto module's publication URI (404 while it is inactive).
export const onGet: RequestHandler = (event) =>
	handlePublicationWellKnown(event);
