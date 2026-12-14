import { defineModule, t } from "~/core";
import socialWebSchema from "./schema";
import { socialWebSettings } from "./settings";
import { FEED_PATH, MODULE_ID, SOCIAL_PATH } from "./urls";

/**
 * Social web (spec 5.3): the site's public, approved notes and articles as an RSS 2.0 feed and
 * as one site-wide Fediverse account that Mastodon and others can follow (#7, Fedify): follows
 * are accepted at once and new, edited and removed posts are pushed to the followers. It reads
 * core's `publicFeed`; its tables hold the account's keys, followers and delivery queue.
 */
export const socialWebModule = defineModule({
	id: MODULE_ID,
	schema: socialWebSchema,
	routes: [FEED_PATH.slice(1), SOCIAL_PATH.slice(1)],
	// SOCIAL_WEB_ACCOUNT, SOCIAL_WEB_SUMMARY, SOCIAL_WEB_UPDATE_INTERVAL, SOCIAL_WEB_ICON
	settings: socialWebSettings,
	// Fediverse following (#7): pushes new, edited and removed posts to the followers, then
	// sends what waits in the outgoing queue (follow acceptances, deliveries and retries).
	schedules: [
		{
			id: "federation",
			every: "1m",
			run: async () => {
				const { deliverChanges, drainQueue } = await import("./delivery");
				await deliverChanges();
				await drainQueue();
			},
		},
	],
	feeds: [
		{
			title: t("social-web.module.news"),
			href: FEED_PATH,
			type: "application/rss+xml",
		},
	],
});
