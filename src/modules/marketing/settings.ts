import { z } from "zod";

/**
 * Deployment settings of the marketing module, read as `moduleSettings("marketing")`.
 * Environment variables `MARKETING_<KEY>`: `MARKETING_N8N_WEBHOOK_URL`, `MARKETING_N8N_SECRET`,
 * `MARKETING_N8N_TIMEOUT_SECONDS`. Pure (zod only): src/env.ts validates it at startup while
 * the module is active. Without a webhook URL only the website formats can be chosen.
 */
export const marketingSettings = z.object({
	/** The n8n webhook every social post is sent to (empty = social formats off). */
	n8nWebhookUrl: z.union([z.string().url(), z.literal("")]).default(""),
	/** Sent as the `X-Marketing-Secret` header; check it in n8n (Header Auth). */
	n8nSecret: z.string().default(""),
	/** How long to wait for n8n's answer (uploading a video to a network can take a while). */
	n8nTimeoutSeconds: z.coerce.number().int().positive().default(120),
});
