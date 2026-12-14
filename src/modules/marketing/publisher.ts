import { moduleSettings } from "~/core";
import type { ChannelId, FormatId } from "./format-ids";

/**
 * Social publishing goes through one adapter. The first (and only) one hands every post to an
 * n8n workflow, which posts it with n8n's own nodes for each network; another service can be
 * added as a second `SocialPublisher` without touching the rest of the module.
 */

/** One post as the publisher receives it. Media are absolute public URLs. */
export interface SocialPost {
	/** The post's id: n8n can use it to recognise a repeated attempt. */
	id: string;
	pieceId: string;
	/** What it is (`short-video`, `story`, …), whatever the channel. */
	format: FormatId;
	/** Where it goes (`instagram`, …): n8n routes by this, then shows the format its way. */
	channel: ChannelId;
	title: string;
	/** Empty where the channel shows no text for the format (stories). */
	text: string;
	imageUrl: string | null;
	videoUrl: string | null;
	/** The piece's website article (article format on social channels). */
	link: string | null;
}

export interface SocialPublisher {
	id: string;
	/** Whether the social channels can be chosen at all. */
	enabled(): boolean;
	/** Posts it; throws `PublishError` with a reason the admin can read. */
	publish(post: SocialPost): Promise<{ url: string | null }>;
}

/** A publish attempt that failed for a reason worth showing (stored on the post). */
export class PublishError extends Error {}

/**
 * n8n: `POST` the post as JSON to `MARKETING_N8N_WEBHOOK_URL` with the header
 * `X-Marketing-Secret: <MARKETING_N8N_SECRET>`. The workflow answers 2xx with
 * `{ "url": "<link to the post>" }` (url optional) once it is posted, any other status
 * (body = the reason) when it is not.
 */
export const n8nPublisher: SocialPublisher = {
	id: "n8n",
	enabled: () => moduleSettings("marketing").n8nWebhookUrl !== "",
	async publish(post) {
		const settings = moduleSettings("marketing");
		let response: Response;
		try {
			response = await fetch(settings.n8nWebhookUrl, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-marketing-secret": settings.n8nSecret,
				},
				body: JSON.stringify(post),
				signal: AbortSignal.timeout(settings.n8nTimeoutSeconds * 1000),
			});
		} catch (err) {
			throw new PublishError(
				`n8n not reachable: ${err instanceof Error ? err.message : String(err)}`,
			);
		}
		const body = await response.text();
		if (!response.ok) {
			throw new PublishError(
				`n8n answered ${response.status}: ${body.slice(0, 500)}`,
			);
		}
		return { url: postUrlFrom(body) };
	},
};

/** The post's link from n8n's answer, when it sent one (an http(s) URL only). */
function postUrlFrom(body: string): string | null {
	let parsed: unknown;
	try {
		parsed = JSON.parse(body);
	} catch {
		return null;
	}
	const url =
		parsed && typeof parsed === "object" && "url" in parsed
			? (parsed as { url: unknown }).url
			: null;
	return typeof url === "string" && /^https?:\/\//.test(url) ? url : null;
}

/** The adapter in use. */
export const socialPublisher: SocialPublisher = n8nPublisher;
