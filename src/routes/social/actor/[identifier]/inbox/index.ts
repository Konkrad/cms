import type { RequestHandler } from "@qwik.dev/router";
import { handleFederationRequest } from "../../../../../modules/social-web/actor";

// The site's Fediverse account (social-web module, Fedify): 404 while the module is inactive.
// Inbox writes are authorized by the sender's HTTP signature, which Fedify checks.
export const onRequest: RequestHandler = (event) =>
	handleFederationRequest(event);
