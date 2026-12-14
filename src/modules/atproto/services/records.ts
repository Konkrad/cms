import { and, eq } from "drizzle-orm";
import { db } from "~/core";
import { type AtprotoRecord, atprotoRecords } from "../schema";

type RecordType = AtprotoRecord["type"];

/** What the site wrote to its PDS. */
export const atprotoRecordsService = {
	async all(): Promise<AtprotoRecord[]> {
		return db.select().from(atprotoRecords);
	},

	async get(type: RecordType, itemId: string) {
		const [row] = await db
			.select()
			.from(atprotoRecords)
			.where(
				and(eq(atprotoRecords.type, type), eq(atprotoRecords.itemId, itemId)),
			);
		return row ?? null;
	},

	async save(row: Omit<AtprotoRecord, "syncedAt">) {
		const syncedAt = new Date().toISOString();
		await db
			.insert(atprotoRecords)
			.values({ ...row, syncedAt })
			.onConflictDoUpdate({
				target: [atprotoRecords.type, atprotoRecords.itemId],
				set: { rkey: row.rkey, uri: row.uri, version: row.version, syncedAt },
			});
	},

	async remove(type: RecordType, itemId: string) {
		await db
			.delete(atprotoRecords)
			.where(
				and(eq(atprotoRecords.type, type), eq(atprotoRecords.itemId, itemId)),
			);
	},
};
