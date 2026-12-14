import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { PasskeyError, passkeysService } from "~/core/auth/passkeys.service";
import { env } from "~/env";
import { createTestUser, openDb } from "./helpers";

/**
 * A software authenticator (ES256, "none" attestation) answering the site's WebAuthn options
 * the way a browser with a passkey would, so the real verification runs.
 */

/** Minimal CBOR: unsigned/negative ints, byte strings, text, maps. */
function cbor(value: unknown): Buffer {
	const head = (major: number, n: number) =>
		n < 24
			? Buffer.from([(major << 5) | n])
			: n < 256
				? Buffer.from([(major << 5) | 24, n])
				: Buffer.from([(major << 5) | 25, n >> 8, n & 255]);
	if (typeof value === "number")
		return value >= 0 ? head(0, value) : head(1, -1 - value);
	if (Buffer.isBuffer(value))
		return Buffer.concat([head(2, value.length), value]);
	if (typeof value === "string") {
		const bytes = Buffer.from(value);
		return Buffer.concat([head(3, bytes.length), bytes]);
	}
	const entries = [...(value as Map<unknown, unknown>)];
	return Buffer.concat([
		head(5, entries.length),
		...entries.flatMap(([k, v]) => [cbor(k), cbor(v)]),
	]);
}

const sha256 = (data: Buffer | string) =>
	createHash("sha256").update(data).digest();
const b64 = (data: Buffer) => data.toString("base64url");

function authenticator() {
	const { privateKey, publicKey } = generateKeyPairSync("ec", {
		namedCurve: "P-256",
	});
	const jwk = publicKey.export({ format: "jwk" });
	const credentialId = Buffer.from(crypto.getRandomValues(new Uint8Array(16)));
	const { hostname, origin } = new URL(env.APP_URL);
	const rpIdHash = sha256(hostname);
	let counter = 0;
	const clientData = (type: string, challenge: string) =>
		Buffer.from(
			JSON.stringify({ type, challenge, origin, crossOrigin: false }),
		);
	const counterBytes = () => {
		const b = Buffer.alloc(4);
		b.writeUInt32BE(counter);
		return b;
	};
	return {
		id: b64(credentialId),
		register(challenge: string) {
			const coseKey = cbor(
				new Map<number, unknown>([
					[1, 2],
					[3, -7],
					[-1, 1],
					[-2, Buffer.from(jwk.x!, "base64url")],
					[-3, Buffer.from(jwk.y!, "base64url")],
				]),
			);
			const idLength = Buffer.alloc(2);
			idLength.writeUInt16BE(credentialId.length);
			const authData = Buffer.concat([
				rpIdHash,
				Buffer.from([0x45]), // UP, UV, AT
				counterBytes(),
				Buffer.alloc(16), // aaguid
				idLength,
				credentialId,
				coseKey,
			]);
			const attestationObject = cbor(
				new Map<string, unknown>([
					["fmt", "none"],
					["attStmt", new Map()],
					["authData", authData],
				]),
			);
			return {
				id: b64(credentialId),
				rawId: b64(credentialId),
				type: "public-key" as const,
				clientExtensionResults: {},
				response: {
					clientDataJSON: b64(clientData("webauthn.create", challenge)),
					attestationObject: b64(attestationObject),
					transports: ["internal" as const],
				},
			};
		},
		login(challenge: string) {
			counter++;
			const authData = Buffer.concat([
				rpIdHash,
				Buffer.from([0x05]), // UP, UV
				counterBytes(),
			]);
			const clientDataJSON = clientData("webauthn.get", challenge);
			const signature = sign(
				"sha256",
				Buffer.concat([authData, sha256(clientDataJSON)]),
				privateKey,
			);
			return {
				id: b64(credentialId),
				rawId: b64(credentialId),
				type: "public-key" as const,
				clientExtensionResults: {},
				response: {
					clientDataJSON: b64(clientDataJSON),
					authenticatorData: b64(authData),
					signature: b64(signature),
				},
			};
		},
	};
}

const user = createTestUser();
afterAll(() => {
	const db = openDb();
	db.prepare("DELETE FROM passkeys WHERE user_id = ?").run(user.userId);
	db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.userId);
	db.close();
	user.cleanup();
});

const person = { id: user.userId, email: "pk@example.com", name: "P K" };

describe("passkeys", () => {
	const device = authenticator();

	it("adds a passkey the browser created and lists it", async () => {
		const { challengeId, options } =
			await passkeysService.registrationOptions(person);
		expect(options.authenticatorSelection?.residentKey).toBe("required");
		await passkeysService.register(
			user.userId,
			challengeId,
			device.register(options.challenge),
			"  Laptop  ",
		);
		const list = await passkeysService.list(user.userId);
		expect(list.map((p) => p.name)).toEqual(["Laptop"]);
		// The next options exclude it, so the same device is not added twice.
		const again = await passkeysService.registrationOptions(person);
		expect(again.options.excludeCredentials?.map((c) => c.id)).toEqual([
			device.id,
		]);
	});

	it("logs in with it and opens a session; a challenge works once", async () => {
		const { challengeId, options } = await passkeysService.loginOptions();
		const answer = device.login(options.challenge);
		const session = await passkeysService.login(challengeId, answer);
		expect(session.token).toBeTruthy();
		const db = openDb();
		const row = db
			.prepare("SELECT user_id FROM sessions WHERE token = ?")
			.get(session.token) as { user_id: string };
		db.close();
		expect(row.user_id).toBe(user.userId);
		expect(
			(await passkeysService.list(user.userId))[0].lastUsedAt,
		).toBeTruthy();

		await expect(passkeysService.login(challengeId, answer)).rejects.toThrow(
			PasskeyError,
		);
	});

	it("refuses a signature for another challenge and an unknown passkey", async () => {
		const first = await passkeysService.loginOptions();
		const second = await passkeysService.loginOptions();
		await expect(
			passkeysService.login(
				second.challengeId,
				device.login(first.options.challenge),
			),
		).rejects.toThrow(PasskeyError);

		const stranger = authenticator();
		const third = await passkeysService.loginOptions();
		await expect(
			passkeysService.login(
				third.challengeId,
				stranger.login(third.options.challenge),
			),
		).rejects.toThrow(PasskeyError);
	});

	it("does not let a login challenge add a passkey, or someone else remove one", async () => {
		const login = await passkeysService.loginOptions();
		await expect(
			passkeysService.register(
				user.userId,
				login.challengeId,
				authenticator().register(login.options.challenge),
				"x",
			),
		).rejects.toThrow(PasskeyError);
		expect(await passkeysService.remove(crypto.randomUUID(), device.id)).toBe(
			false,
		);
		expect(await passkeysService.remove(user.userId, device.id)).toBe(true);
		expect(await passkeysService.list(user.userId)).toEqual([]);
	});
});
