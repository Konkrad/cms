/**
 * Paths of the social-web module. No imports: the raw request hook (`raw-request.ts`, loaded by
 * vite.config.ts and the production server before the app) uses them too.
 */

/** The module id (`modules.config.ts`, `CMS_MODULES`). */
export const MODULE_ID = "social-web";

/** Site path of the RSS feed (`src/routes/feed.xml`). */
export const FEED_PATH = "/feed.xml";

/** Base path of the Fediverse account's documents (`src/routes/social`). */
export const SOCIAL_PATH = "/social";

/** The shared inbox: other servers deliver follows (and anything else) here. */
export const INBOX_PATH = `${SOCIAL_PATH}/inbox`;

/** The account (`{identifier}` = its name) and its own inbox and followers (Fedify templates). */
export const ACTOR_PATH = `${SOCIAL_PATH}/actor/{identifier}`;
export const ACTOR_INBOX_PATH = `${ACTOR_PATH}/inbox`;
export const FOLLOWERS_PATH = `${ACTOR_PATH}/followers`;

/** Whether a site path is one of the inboxes (writes from other servers land there). */
export const isInboxPath = (path: string): boolean =>
	path === INBOX_PATH || /^\/social\/actor\/[^/]+\/inbox$/.test(path);
