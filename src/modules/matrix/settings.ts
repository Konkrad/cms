import { z } from "zod";

/**
 * Deployment settings of the matrix module, read as `moduleSettings("matrix")`. Environment
 * variables `MATRIX_<KEY>`: `MATRIX_HOMESERVER_URL`, `MATRIX_ACCESS_TOKEN`, `MATRIX_ROOM_KINDS`,
 * `MATRIX_SPACE_NAME`. Pure (zod only): src/env.ts validates it at startup while the module is
 * active. Without a homeserver and token the module does nothing.
 */
export const matrixSettings = z.object({
	/** Base URL of the homeserver's client API, e.g. `https://matrix.example.org` (tuwunel). */
	homeserverUrl: z.union([z.literal(""), z.string().url()]).default(""),
	/** Access token of the bot account that creates the rooms and invites people. */
	accessToken: z.string().default(""),
	/** Scope kinds that get a room (comma-separated; members of the scopes below count). */
	roomKinds: z
		.string()
		.default("chapter")
		.transform((value) =>
			value
				.split(",")
				.map((kind) => kind.trim())
				.filter(Boolean),
		),
	/** Name of the organisation's space (empty = the site name). */
	spaceName: z.string().default(""),
});
