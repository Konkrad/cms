import {
	getDescendants,
	getRootScope,
	getSiteInfo,
	listMembers,
	moduleSettings,
	requirementValuesByUser,
} from "~/core";
import { MatrixError, matrixClient } from "./matrix-client";
import { MATRIX_ACCOUNT, matrixIdOf } from "./requirements";
import { matrixRoomsService } from "./services/rooms";

/** What one run changed (for tests and logs). */
export interface MatrixSyncResult {
	created: number;
	renamed: number;
	invited: number;
	removed: number;
	refused: number;
}

/** A refusal for one person must not stop the run; anything else (server down) bubbles. */
async function refusable(work: () => Promise<void>): Promise<boolean> {
	try {
		await work();
		return true;
	} catch (error) {
		if (error instanceof MatrixError && error.isRefusal) return false;
		throw error;
	}
}

const alreadyThere = (error: unknown) =>
	error instanceof MatrixError && /already/i.test(error.message);

/**
 * Brings the homeserver in line with the site (the `matrix.sync` schedule): one space for the
 * organisation, one room in it per scope of `roomKinds`, the room named like the scope; members
 * of the scope (and the scopes below) who gave a Matrix ID are invited, people who left or
 * changed their ID are removed. Rooms of deleted scopes are left alone. Idempotent.
 */
export async function syncMatrix(): Promise<MatrixSyncResult | null> {
	const settings = moduleSettings("matrix");
	if (!settings.homeserverUrl || !settings.accessToken) return null;
	const root = await getRootScope();
	if (!root) return null;

	const client = matrixClient(settings);
	const via = (await client.whoami()).split(":").slice(1).join(":");
	const result: MatrixSyncResult = {
		created: 0,
		renamed: 0,
		invited: 0,
		removed: 0,
		refused: 0,
	};
	const known = new Map(
		(await matrixRoomsService.rooms()).map((r) => [r.scopeId, r]),
	);

	async function ensureRoom(
		scopeId: string,
		name: string,
		space?: string,
	): Promise<string> {
		const existing = known.get(scopeId);
		if (existing) {
			if (existing.name !== name) {
				await client.setName(existing.roomId, name);
				await matrixRoomsService.rename(scopeId, name);
				result.renamed++;
			}
			return existing.roomId;
		}
		const roomId = await client.createRoom({
			name,
			space: !space,
			parent: space ? { roomId: space, via } : undefined,
		});
		if (space) await client.addToSpace(space, roomId, via);
		await matrixRoomsService.saveRoom(scopeId, roomId, name);
		result.created++;
		return roomId;
	}

	/** Invites `wanted` (user id → Matrix ID) and removes everyone else the bot invited. */
	async function reconcile(
		scopeId: string,
		roomId: string,
		wanted: Map<string, string>,
	) {
		const invites = new Map(
			(await matrixRoomsService.invites(scopeId)).map((i) => [i.userId, i]),
		);
		for (const [userId, invite] of invites) {
			if (wanted.get(userId) === invite.matrixId) continue;
			// Kicking someone who already left is refused; the row goes either way.
			await refusable(() =>
				client.kick(roomId, invite.matrixId, "No longer a member"),
			);
			await matrixRoomsService.removeInvite(scopeId, userId);
			result.removed++;
		}
		for (const [userId, matrixId] of wanted) {
			if (invites.get(userId)?.matrixId === matrixId) continue;
			let done = false;
			try {
				await client.invite(roomId, matrixId);
				done = true;
			} catch (error) {
				// Already invited or joined: count it as ours. Unknown users are tried next run.
				if (alreadyThere(error)) done = true;
				else if (!(error instanceof MatrixError && error.isRefusal))
					throw error;
			}
			if (done) {
				await matrixRoomsService.saveInvite(scopeId, userId, matrixId);
				result.invited++;
			} else {
				result.refused++;
			}
		}
	}

	const spaceId = await ensureRoom(
		root.id,
		settings.spaceName || getSiteInfo().name,
	);
	const roomScopes = (await getDescendants(root.id)).filter((s) =>
		settings.roomKinds.includes(s.kind),
	);
	const everyone = new Map<string, string>();
	for (const scope of roomScopes) {
		const roomId = await ensureRoom(scope.id, scope.name, spaceId);
		const members = await listMembers(scope.id, { includeDescendants: true });
		const values = await requirementValuesByUser(
			[MATRIX_ACCOUNT],
			members.map((m) => m.id),
		);
		const wanted = new Map<string, string>();
		for (const member of members) {
			const matrixId = matrixIdOf(values.get(member.id)?.[MATRIX_ACCOUNT]);
			if (matrixId) wanted.set(member.id, matrixId);
		}
		await reconcile(scope.id, roomId, wanted);
		for (const [userId, matrixId] of wanted) everyone.set(userId, matrixId);
	}
	// The space: everyone who has a room in it, so they see the organisation's other rooms.
	await reconcile(root.id, spaceId, everyone);
	return result;
}
