import {
	Article,
	Create,
	Delete,
	Note,
	Tombstone,
	Update,
} from "@fedify/vocab";
import { publicFeed } from "~/core";
import {
	AS_CONTEXT,
	type AsDocument,
	toAsObject,
	toTombstone,
} from "./activitystreams";
import { socialFederation } from "./federation";
import { toFeedItems } from "./items";
import { announcedService, followersService } from "./services/followers";
import { DbKvStore } from "./services/kv";
import { accountName, siteBase, socialUrls } from "./urls";

const CURSOR_KEY = ["cms", "delivery-cursor"] as const;

const itemKey = (type: string, id: string) => `${type}:${id}`;

async function vocabObject(doc: AsDocument) {
	const json = { "@context": AS_CONTEXT, ...doc };
	return doc.type === "Article"
		? Article.fromJsonLd(json)
		: doc.type === "Tombstone"
			? Tombstone.fromJsonLd(json)
			: Note.fromJsonLd(json);
}

/**
 * Pushes what changed in the public feeds since the last run to the followers (#7): a post
 * published since as a Create, a post the followers already got and that was edited as an
 * Update, a post they got that was deleted or made non-public as a Delete. Without followers
 * nothing is sent (the cursor still moves on), and the first run only starts the cursor, so
 * turning following on never floods anyone with old posts. Returns how many were sent.
 */
export async function deliverChanges(now = new Date()): Promise<number> {
	const kv = new DbKvStore();
	const since = await kv.get<string>(CURSOR_KEY);
	const until = now.toISOString();
	await kv.set(CURSOR_KEY, until);
	if (!since || (await followersService.count()) === 0) return 0;

	const { items, tombstones } = await publicFeed.changedSince(since);
	if (!items.length && !tombstones.length) return 0;
	const { federation } = socialFederation();
	const ctx = federation.createContext(new URL(siteBase()), undefined);
	const sender = { identifier: accountName() };
	const urls = socialUrls();
	const actor = new URL(urls.actor);
	const announced = await announcedService.which([
		...items.map((i) => itemKey(i.type, i.id)),
		...tombstones.map((t) => itemKey(t.type, t.itemId)),
	]);
	let sent = 0;

	for (const item of await toFeedItems(items)) {
		const key = itemKey(item.type, item.id);
		const object = await vocabObject(toAsObject(item));
		const common = {
			actor,
			object,
			tos: object.toIds,
			ccs: object.ccIds,
		};
		const activity = announced.has(key)
			? new Update({
					...common,
					id: new URL(`${item.objectId}#update-${Date.now()}`),
					updated: object.updated ?? undefined,
				})
			: new Create({
					...common,
					id: new URL(urls.activity("create", item.type, item.id)),
					published: object.published ?? undefined,
				});
		await ctx.sendActivity(sender, "followers", activity, {
			preferSharedInbox: true,
		});
		await announcedService.mark(key);
		sent++;
	}

	for (const tombstone of tombstones) {
		const key = itemKey(tombstone.type, tombstone.itemId);
		if (!announced.has(key)) continue;
		const object = await vocabObject(toTombstone(tombstone));
		await ctx.sendActivity(
			sender,
			"followers",
			new Delete({
				id: new URL(urls.activity("delete", tombstone.type, tombstone.itemId)),
				actor,
				object,
				tos: [new URL("https://www.w3.org/ns/activitystreams#Public")],
				ccs: [new URL(urls.followers)],
			}),
			{ preferSharedInbox: true },
		);
		await announcedService.forget(key);
		sent++;
	}
	return sent;
}

/** Sends what waits in the outgoing queue (follow acceptances, posts to each server). */
export async function drainQueue(): Promise<number> {
	const { federation, queue } = socialFederation();
	return queue.drain((message) =>
		federation.processQueuedTask(undefined, message as never),
	);
}
