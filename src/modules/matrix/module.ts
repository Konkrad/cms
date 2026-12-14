import { defineModule } from "~/core";
import { matrixRequirements } from "./requirements";
import schema from "./schema";
import { matrixSettings } from "./settings";

/**
 * Matrix (issue #81): one private room per chapter on the organisation's homeserver (tuwunel),
 * grouped in one space; members who gave their Matrix ID in their settings are invited and
 * removed again when they leave. Does nothing until a homeserver and bot token are configured.
 */
export const matrixModule = defineModule({
	id: "matrix",
	schema,
	// MATRIX_HOMESERVER_URL, MATRIX_ACCESS_TOKEN, MATRIX_ROOM_KINDS, MATRIX_SPACE_NAME
	settings: matrixSettings,
	requirements: matrixRequirements,
	slots: ["profile.settings"],
	schedules: [
		{
			id: "sync",
			every: "15m",
			run: async () => {
				await (await import("./sync")).syncMatrix();
			},
		},
	],
});
