import { z } from "zod";

/**
 * Deployment settings of the atproto module, read as `moduleSettings("atproto")`. Environment
 * variables `ATPROTO_<KEY>`: `ATPROTO_PDS_URL`, `ATPROTO_IDENTIFIER`, `ATPROTO_APP_PASSWORD`,
 * `ATPROTO_DESCRIPTION`. Pure (zod only): src/env.ts validates it at startup while the module
 * is active. Without a PDS, account and password the module publishes nothing.
 */
export const atprotoSettings = z.object({
	/** The PDS that holds the site's account, e.g. `https://pds.example.org` (any PDS). */
	pdsUrl: z.union([z.literal(""), z.string().url()]).default(""),
	/** The account's handle or DID. */
	identifier: z.string().default(""),
	/** An app password of the account (never the main password). */
	appPassword: z.string().default(""),
	/** The publication's description (empty = none). */
	description: z.string().max(3000).default(""),
});
