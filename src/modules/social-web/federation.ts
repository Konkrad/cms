import {
	createFederation,
	exportJwk,
	type Federation,
	type FederationOptions,
	generateCryptoKeyPair,
	importJwk,
	type KvStore,
} from "@fedify/fedify";
import {
	Accept,
	Delete,
	Endpoints,
	Follow,
	getActorHandle,
	Image,
	isActor,
	Service,
	Undo,
} from "@fedify/vocab";
import { getSiteInfo, moduleSettings } from "~/core";
import { imageMediaType } from "./items";
import {
	ACTOR_INBOX_PATH,
	ACTOR_PATH,
	FOLLOWERS_PATH,
	INBOX_PATH,
} from "./paths";
import { followersService, keysService } from "./services/followers";
import { DbKvStore } from "./services/kv";
import { DbMessageQueue } from "./services/queue";
import {
	absoluteUrl,
	accountName,
	MODULE_ID,
	siteBase,
	socialUrls,
} from "./urls";

/** Followers per page of the followers collection. */
const FOLLOWERS_PAGE_SIZE = 50;

/**
 * The account's two key pairs, made on first use and stored: RSA (HTTP Signatures, which
 * Mastodon checks) and Ed25519 (object integrity proofs).
 */
async function keyPairs(identifier: string): Promise<CryptoKeyPair[]> {
	let row = await keysService.get(identifier);
	if (!row) {
		const rsa = await generateCryptoKeyPair("RSASSA-PKCS1-v1_5");
		const ed = await generateCryptoKeyPair("Ed25519");
		await keysService.save({
			id: identifier,
			rsaPrivate: await exportJwk(rsa.privateKey),
			rsaPublic: await exportJwk(rsa.publicKey),
			ed25519Private: await exportJwk(ed.privateKey),
			ed25519Public: await exportJwk(ed.publicKey),
			createdAt: new Date().toISOString(),
		});
		row = await keysService.get(identifier);
		if (!row) throw new Error("Could not store the social-web keys");
	}
	const pair = async (priv: unknown, pub: unknown): Promise<CryptoKeyPair> => ({
		privateKey: await importJwk(priv as JsonWebKey, "private"),
		publicKey: await importJwk(pub as JsonWebKey, "public"),
	});
	return [
		await pair(row.rsaPrivate, row.rsaPublic),
		await pair(row.ed25519Private, row.ed25519Public),
	];
}

/** Test hooks: a document loader that serves fake remote actors, a memory store. */
export type FederationTestOptions = Pick<
	FederationOptions<void>,
	| "documentLoaderFactory"
	| "authenticatedDocumentLoaderFactory"
	| "allowPrivateAddress"
> & { kv?: KvStore };

let built: { federation: Federation<void>; queue: DbMessageQueue } | null =
	null;
let testOptions: FederationTestOptions | undefined;

/** Tests: build the federation again with these options (undefined = the real ones). */
export function setFederationTestOptions(
	options: FederationTestOptions | undefined,
): void {
	testOptions = options;
	built = null;
}

/**
 * The site's Fediverse account (#7), served by Fedify: the actor `@<account>@<host>` (a
 * `Service`), WebFinger, its inbox and the shared inbox (follows are accepted at once and
 * stored), and its followers collection. Posts and the outbox stay this module's own
 * documents (`outbox.ts`); new and changed posts are pushed to the followers by `delivery.ts`.
 * Outgoing activities go through a database queue drained by the `federation` schedule.
 */
export function socialFederation(): {
	federation: Federation<void>;
	queue: DbMessageQueue;
} {
	if (built) return built;
	const queue = new DbMessageQueue();
	const federation = createFederation<void>({
		kv: testOptions?.kv ?? new DbKvStore(),
		// Inbox activities are handled in the request; deliveries wait in the queue.
		queue: { outbox: queue, fanout: queue },
		manuallyStartQueue: true,
		origin: siteBase(),
		documentLoaderFactory: testOptions?.documentLoaderFactory,
		authenticatedDocumentLoaderFactory:
			testOptions?.authenticatedDocumentLoaderFactory,
		allowPrivateAddress: testOptions?.allowPrivateAddress,
	});

	federation
		.setActorDispatcher(ACTOR_PATH, async (ctx, identifier) => {
			if (identifier !== accountName()) return null;
			const settings = moduleSettings(MODULE_ID);
			const site = getSiteInfo();
			const keys = await ctx.getActorKeyPairs(identifier);
			const iconUrl = absoluteUrl(settings.icon);
			return new Service({
				id: ctx.getActorUri(identifier),
				preferredUsername: identifier,
				name: site.name,
				summary: `<p>${escapeText(settings.summary || site.name)}</p>`,
				url: new URL(`${siteBase()}/`),
				icon: new Image({
					url: new URL(iconUrl),
					mediaType: imageMediaType(iconUrl),
				}),
				inbox: ctx.getInboxUri(identifier),
				outbox: new URL(socialUrls().outbox),
				followers: ctx.getFollowersUri(identifier),
				endpoints: new Endpoints({ sharedInbox: ctx.getInboxUri() }),
				manuallyApprovesFollowers: false,
				discoverable: true,
				indexable: true,
				publicKey: keys[0].cryptographicKey,
				assertionMethods: keys.map((k) => k.multikey),
			});
		})
		.setKeyPairsDispatcher((_ctx, identifier) =>
			identifier === accountName() ? keyPairs(identifier) : [],
		);

	federation
		.setFollowersDispatcher(
			FOLLOWERS_PATH,
			async (_ctx, identifier, cursor) => {
				if (identifier !== accountName()) return null;
				// No cursor: the whole collection (Fedify asks so when sending to the followers).
				const page = await followersService.page(
					cursor === null ? null : FOLLOWERS_PAGE_SIZE,
					cursor || null,
				);
				return {
					items: page.followers.map((f) => ({
						id: new URL(f.actorId),
						inboxId: new URL(f.inbox),
						endpoints: f.sharedInbox
							? { sharedInbox: new URL(f.sharedInbox) }
							: null,
					})),
					nextCursor: page.next,
				};
			},
		)
		.setFirstCursor(() => "")
		.setCounter((_ctx, identifier) =>
			identifier === accountName() ? followersService.count() : null,
		);

	federation
		.setInboxListeners(ACTOR_INBOX_PATH, INBOX_PATH)
		.on(Follow, async (ctx, follow) => {
			if (!follow.id || !follow.objectId) return;
			const target = ctx.parseUri(follow.objectId);
			if (target?.type !== "actor" || target.identifier !== accountName())
				return;
			const follower = await follow.getActor(ctx);
			if (!isActor(follower) || !follower.id || !follower.inboxId) return;
			await followersService.add({
				actorId: follower.id.href,
				inbox: follower.inboxId.href,
				sharedInbox: follower.endpoints?.sharedInbox?.href ?? null,
				handle: await getActorHandle(follower).catch(() => null),
			});
			await ctx.sendActivity(
				{ identifier: target.identifier },
				follower,
				new Accept({
					id: new URL(
						`#accepts/${crypto.randomUUID()}`,
						ctx.getActorUri(target.identifier),
					),
					actor: follow.objectId,
					object: follow,
				}),
			);
		})
		.on(Undo, async (ctx, undo) => {
			const object = await undo.getObject(ctx);
			if (!(object instanceof Follow)) return;
			// Only the follower themself can take their follow back.
			if (!undo.actorId || object.actorId?.href !== undo.actorId.href) return;
			await followersService.remove(undo.actorId.href);
		})
		.on(Delete, async (_ctx, del) => {
			// An account that deleted itself stops being a follower.
			if (del.actorId && del.objectId?.href === del.actorId.href)
				await followersService.remove(del.actorId.href);
		});

	built = { federation, queue };
	return built;
}

function escapeText(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}
