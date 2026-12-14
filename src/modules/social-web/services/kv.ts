import type {
	KvKey,
	KvStore,
	KvStoreListEntry,
	KvStoreSetOptions,
} from "@fedify/fedify";
import { and, eq, gt, isNull, like, lte, or } from "drizzle-orm";
import { db } from "~/core";
import { socialWebKv } from "../schema";

const encode = (key: KvKey): string => JSON.stringify(key);
const live = (now: string) =>
	or(isNull(socialWebKv.expiresAt), gt(socialWebKv.expiresAt, now));

/** Fedify's key–value store on the site's database (expired entries read as missing). */
export class DbKvStore implements KvStore {
	async get<T = unknown>(key: KvKey): Promise<T | undefined> {
		const now = new Date().toISOString();
		const [row] = await db
			.select({ value: socialWebKv.value })
			.from(socialWebKv)
			.where(and(eq(socialWebKv.key, encode(key)), live(now)));
		return row ? (row.value as T) : undefined;
	}

	async set(
		key: KvKey,
		value: unknown,
		options?: KvStoreSetOptions,
	): Promise<void> {
		const expiresAt = options?.ttl
			? new Date(
					Date.now() + options.ttl.total({ unit: "millisecond" }),
				).toISOString()
			: null;
		await db
			.insert(socialWebKv)
			.values({ key: encode(key), value: value ?? null, expiresAt })
			.onConflictDoUpdate({
				target: socialWebKv.key,
				set: { value: value ?? null, expiresAt },
			});
		// Housekeeping: drop what has expired (cheap with the index).
		await db
			.delete(socialWebKv)
			.where(lte(socialWebKv.expiresAt, new Date().toISOString()));
	}

	async delete(key: KvKey): Promise<void> {
		await db.delete(socialWebKv).where(eq(socialWebKv.key, encode(key)));
	}

	async *list(prefix?: KvKey): AsyncIterable<KvStoreListEntry> {
		const now = new Date().toISOString();
		// `["a","b"]` encodes as `["a","b"`…: a prefix of the key's JSON without its `]`.
		const start = prefix ? encode(prefix).slice(0, -1) : "[";
		const rows = await db
			.select()
			.from(socialWebKv)
			.where(
				and(
					like(socialWebKv.key, `${start.replace(/[%_\\]/g, "\\$&")}%`),
					live(now),
				),
			);
		for (const row of rows) {
			const key = JSON.parse(row.key) as KvKey;
			if (prefix && !prefix.every((part, i) => key[i] === part)) continue;
			yield { key, value: row.value };
		}
	}
}
