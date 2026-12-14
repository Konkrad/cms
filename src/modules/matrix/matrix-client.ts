/**
 * The few Matrix client-server API calls the module needs (spec: matrix.org client-server API
 * v3), made as the bot account. Server-only.
 */

export class MatrixError extends Error {
	constructor(
		readonly status: number,
		readonly errcode: string,
		message: string,
	) {
		super(`Matrix ${status} ${errcode}: ${message}`);
		this.name = "MatrixError";
	}

	/** The homeserver refused this one request (unknown user, not allowed, already done). */
	get isRefusal(): boolean {
		return this.status >= 400 && this.status < 500 && this.status !== 429;
	}
}

export interface MatrixClientOptions {
	homeserverUrl: string;
	accessToken: string;
}

export function matrixClient({
	homeserverUrl,
	accessToken,
}: MatrixClientOptions) {
	const base = `${homeserverUrl.replace(/\/+$/, "")}/_matrix/client/v3`;

	async function call<T>(
		method: "GET" | "POST" | "PUT",
		path: string,
		body?: unknown,
	): Promise<T> {
		const response = await fetch(`${base}${path}`, {
			method,
			headers: {
				Authorization: `Bearer ${accessToken}`,
				...(body === undefined ? {} : { "Content-Type": "application/json" }),
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		});
		const data = (await response.json().catch(() => ({}))) as Record<
			string,
			unknown
		>;
		if (!response.ok) {
			throw new MatrixError(
				response.status,
				String(data.errcode ?? "M_UNKNOWN"),
				String(data.error ?? response.statusText),
			);
		}
		return data as T;
	}

	const room = (roomId: string) => `/rooms/${encodeURIComponent(roomId)}`;

	return {
		/** The bot's own user id (`@bot:server`); its server name is used in `via` lists. */
		async whoami(): Promise<string> {
			return (await call<{ user_id: string }>("GET", "/account/whoami"))
				.user_id;
		},

		/** A private, invite-only room (or space), optionally inside a parent space. */
		async createRoom(options: {
			name: string;
			space?: boolean;
			parent?: { roomId: string; via: string };
		}): Promise<string> {
			const { room_id } = await call<{ room_id: string }>(
				"POST",
				"/createRoom",
				{
					name: options.name,
					preset: "private_chat",
					visibility: "private",
					...(options.space ? { creation_content: { type: "m.space" } } : {}),
					initial_state: options.parent
						? [
								{
									type: "m.space.parent",
									state_key: options.parent.roomId,
									content: { via: [options.parent.via], canonical: true },
								},
							]
						: [],
				},
			);
			return room_id;
		},

		/** Lists `childId` in the space (`m.space.child`). */
		async addToSpace(spaceId: string, childId: string, via: string) {
			await call(
				"PUT",
				`${room(spaceId)}/state/m.space.child/${encodeURIComponent(childId)}`,
				{ via: [via] },
			);
		},

		async setName(roomId: string, name: string) {
			await call("PUT", `${room(roomId)}/state/m.room.name/`, { name });
		},

		async invite(roomId: string, userId: string) {
			await call("POST", `${room(roomId)}/invite`, { user_id: userId });
		},

		async kick(roomId: string, userId: string, reason: string) {
			await call("POST", `${room(roomId)}/kick`, { user_id: userId, reason });
		},
	};
}

export type MatrixClient = ReturnType<typeof matrixClient>;
