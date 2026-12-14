import { createHash } from "node:crypto";
import {
	getSiteInfo,
	moduleSettings,
	publicFeed,
	textExcerpt,
	withItemUrls,
} from "~/core";
import { openPdsSession, type PdsSession } from "./pds-client";
import { atprotoRecordsService } from "./services/records";
import { nextTid } from "./tid";

export const PUBLICATION = "site.standard.publication";
export const DOCUMENT = "site.standard.document";

/** At most this many public articles are published (newest first). */
const MAX_DOCUMENTS = 5000;
const SITE_ITEM = "site";

/** What one run changed (for tests and logs). */
export interface AtprotoSyncResult {
	published: number;
	updated: number;
	deleted: number;
}

const iso = (value: string) => new Date(value).toISOString();
const siteUrl = () => getSiteInfo().url.replace(/\/+$/, "");

function publicationRecord() {
	const { description } = moduleSettings("atproto");
	return {
		$type: PUBLICATION,
		url: siteUrl(),
		name: getSiteInfo().name,
		...(description ? { description } : {}),
		preferences: { showInDiscover: true },
	};
}

const versionOf = (record: object) =>
	createHash("sha1").update(JSON.stringify(record)).digest("base64url");

/**
 * Publishes the site to its account on an external PDS with the standard.site lexicons (the
 * `atproto.sync` schedule): one `site.standard.publication` for the site and one
 * `site.standard.document` per public, published article, updated when the article changes and
 * deleted when it is deleted or no longer public. Signs in only when something changed.
 */
export async function syncAtproto(): Promise<AtprotoSyncResult | null> {
	const settings = moduleSettings("atproto");
	if (!settings.pdsUrl || !settings.identifier || !settings.appPassword)
		return null;

	const publication = publicationRecord();
	const publicationVersion = versionOf(publication);
	const articles = await withItemUrls(
		"core:article",
		(
			await publicFeed.items({ types: ["article"], limit: MAX_DOCUMENTS })
		).filter((row) => row.type === "article"),
	);
	const records = new Map(
		(await atprotoRecordsService.all()).map((r) => [
			`${r.type}:${r.itemId}`,
			r,
		]),
	);
	const stored = records.get(`publication:${SITE_ITEM}`);
	const changed = articles.filter(
		(a) => records.get(`article:${a.id}`)?.version !== a.updatedAt,
	);
	const live = new Set(articles.map((a) => a.id));
	const gone = [...records.values()].filter(
		(r) => r.type === "article" && !live.has(r.itemId),
	);
	if (
		stored?.version === publicationVersion &&
		changed.length === 0 &&
		gone.length === 0
	)
		return { published: 0, updated: 0, deleted: 0 };

	const session: PdsSession = await openPdsSession(settings);
	const result: AtprotoSyncResult = { published: 0, updated: 0, deleted: 0 };

	let publicationUri = stored?.uri;
	if (stored?.version !== publicationVersion) {
		const rkey = stored?.rkey ?? nextTid();
		publicationUri = await session.putRecord(PUBLICATION, rkey, publication);
		await atprotoRecordsService.save({
			type: "publication",
			itemId: SITE_ITEM,
			rkey,
			uri: publicationUri,
			version: publicationVersion,
		});
	}

	for (const article of changed) {
		const existing = records.get(`article:${article.id}`);
		const rkey = existing?.rkey ?? nextTid();
		const uri = await session.putRecord(DOCUMENT, rkey, {
			$type: DOCUMENT,
			site: publicationUri,
			path: article.url,
			title: article.title,
			description: textExcerpt(article.body, 300),
			textContent: textExcerpt(article.body, 100_000),
			publishedAt: iso(article.publishedAt ?? article.updatedAt),
			updatedAt: iso(article.updatedAt),
		});
		await atprotoRecordsService.save({
			type: "article",
			itemId: article.id,
			rkey,
			uri,
			version: article.updatedAt,
		});
		if (existing) result.updated++;
		else result.published++;
	}

	for (const record of gone) {
		await session.deleteRecord(DOCUMENT, record.rkey);
		await atprotoRecordsService.remove("article", record.itemId);
		result.deleted++;
	}
	return result;
}

/** The publication's `at://` URI once published (for `/.well-known/site.standard.publication`). */
export async function publicationUri(): Promise<string | null> {
	return (
		(await atprotoRecordsService.get("publication", SITE_ITEM))?.uri ?? null
	);
}
