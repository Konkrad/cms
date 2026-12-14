/**
 * The few XRPC calls the module makes to the site account's PDS (`com.atproto.*`). Server-only.
 */

export class PdsError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		message: string,
	) {
		super(`PDS ${status} ${code}: ${message}`);
		this.name = "PdsError";
	}
}

export interface PdsSession {
	did: string;
	putRecord(collection: string, rkey: string, record: object): Promise<string>;
	deleteRecord(collection: string, rkey: string): Promise<void>;
}

async function xrpc<T>(
	pdsUrl: string,
	method: string,
	body: object,
	token?: string,
): Promise<T> {
	const response = await fetch(`${pdsUrl.replace(/\/+$/, "")}/xrpc/${method}`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			...(token ? { Authorization: `Bearer ${token}` } : {}),
		},
		body: JSON.stringify(body),
	});
	const data = (await response.json().catch(() => ({}))) as Record<
		string,
		unknown
	>;
	if (!response.ok)
		throw new PdsError(
			response.status,
			String(data.error ?? "Error"),
			String(data.message ?? response.statusText),
		);
	return data as T;
}

/** Signs in with an app password (`com.atproto.server.createSession`). */
export async function openPdsSession(options: {
	pdsUrl: string;
	identifier: string;
	appPassword: string;
}): Promise<PdsSession> {
	const { did, accessJwt } = await xrpc<{ did: string; accessJwt: string }>(
		options.pdsUrl,
		"com.atproto.server.createSession",
		{ identifier: options.identifier, password: options.appPassword },
	);
	return {
		did,
		async putRecord(collection, rkey, record) {
			const { uri } = await xrpc<{ uri: string }>(
				options.pdsUrl,
				"com.atproto.repo.putRecord",
				// The standard.site lexicons are not known to every PDS: store without validation.
				{ repo: did, collection, rkey, record, validate: false },
				accessJwt,
			);
			return uri;
		},
		async deleteRecord(collection, rkey) {
			await xrpc(
				options.pdsUrl,
				"com.atproto.repo.deleteRecord",
				{ repo: did, collection, rkey },
				accessJwt,
			);
		},
	};
}
