import type { IncomingMessage } from "node:http";
import { requestPath, vouchForOrigin } from "../../core/router/server-origin";
import { isInboxPath } from "./paths";

const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Other Fediverse servers deliver to the inboxes with a POST from their own origin, which
 * Qwik's origin check would answer with 403 before the route runs. The inbox authorizes by
 * the HTTP signature of the sending server (checked by Fedify), never by cookie, so writes to
 * the inbox paths pass the check (`vouchForOrigin`). Runs before Qwik
 * (`src/core/registry/raw-request.ts`).
 */
export function allowInboxWrite(
	req: IncomingMessage,
	serverOrigin: string,
): void {
	if (READS.has(req.method ?? "GET")) return;
	if (!isInboxPath(requestPath(req))) return;
	vouchForOrigin(req, serverOrigin);
}
