import { defineModule } from "~/core";
import schema from "./schema";
import { atprotoSettings } from "./settings";

/**
 * AT Protocol (issue #34): publishes the site's public articles to an account on an external,
 * configurable PDS (not necessarily Bluesky's) with the standard.site lexicons, so they can be
 * read and subscribed to from apps of the Atmosphere. Does nothing until a PDS, account and app
 * password are configured.
 */
export const atprotoModule = defineModule({
	id: "atproto",
	schema,
	// ATPROTO_PDS_URL, ATPROTO_IDENTIFIER, ATPROTO_APP_PASSWORD, ATPROTO_DESCRIPTION
	settings: atprotoSettings,
	schedules: [
		{
			id: "sync",
			every: "15m",
			run: async () => {
				await (await import("./sync")).syncAtproto();
			},
		},
	],
});
