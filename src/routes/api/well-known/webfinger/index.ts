import type { RequestHandler } from "@qwik.dev/router";
import { handleFederationRequest } from "../../../../modules/social-web/actor";

// `/.well-known/webfinger`, rewritten here by `rewriteWellKnown` (Qwik never routes
// `/.well-known`). Answered by Fedify for the social-web account (404 while inactive).
export const onGet: RequestHandler = (event) =>
	handleFederationRequest(event, "/.well-known/webfinger");
