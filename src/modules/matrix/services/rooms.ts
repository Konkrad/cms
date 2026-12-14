import { and, eq } from "drizzle-orm";
import { db } from "~/core";
import { type MatrixInvite, matrixInvites, matrixRooms } from "../schema";

/** The module's bookkeeping: which scope has which room and whom the bot invited. */
export const matrixRoomsService = {
	async rooms() {
		return db.select().from(matrixRooms);
	},

	async saveRoom(scopeId: string, roomId: string, name: string) {
		await db
			.insert(matrixRooms)
			.values({ scopeId, roomId, name })
			.onConflictDoUpdate({
				target: matrixRooms.scopeId,
				set: { roomId, name },
			});
	},

	async rename(scopeId: string, name: string) {
		await db
			.update(matrixRooms)
			.set({ name })
			.where(eq(matrixRooms.scopeId, scopeId));
	},

	async invites(scopeId: string): Promise<MatrixInvite[]> {
		return db
			.select()
			.from(matrixInvites)
			.where(eq(matrixInvites.scopeId, scopeId));
	},

	async saveInvite(scopeId: string, userId: string, matrixId: string) {
		await db
			.insert(matrixInvites)
			.values({ scopeId, userId, matrixId })
			.onConflictDoUpdate({
				target: [matrixInvites.scopeId, matrixInvites.userId],
				set: { matrixId, invitedAt: new Date().toISOString() },
			});
	},

	async removeInvite(scopeId: string, userId: string) {
		await db
			.delete(matrixInvites)
			.where(
				and(
					eq(matrixInvites.scopeId, scopeId),
					eq(matrixInvites.userId, userId),
				),
			);
	},
};
