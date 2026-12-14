import {
	type AuthenticationResponseJSON,
	generateAuthenticationOptions,
	generateRegistrationOptions,
	type PublicKeyCredentialCreationOptionsJSON,
	type PublicKeyCredentialRequestOptionsJSON,
	type RegistrationResponseJSON,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { and, eq, gt, lt } from "drizzle-orm";
import { createSessionForUser } from "~/core/auth/email-auth.service";
import { passkeyChallenges, passkeys } from "~/core/auth/schema/passkeys";
import { db } from "~/core/db/connection";
import { t } from "~/core/i18n";
import { env } from "~/env";

/** A challenge is answered within 5 minutes, once. */
const CHALLENGE_TTL_MS = 5 * 60_000;
/** At most this many passkeys per person. */
export const MAX_PASSKEYS = 10;

/** Thrown for a passkey that cannot be added or used; the message is for the person. */
export class PasskeyError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "PasskeyError";
	}
}

/** The site as the browser sees it: passkeys are bound to this host. */
function relyingParty() {
	const url = new URL(env.APP_URL);
	return { rpID: url.hostname, origin: url.origin, rpName: env.APP_NAME };
}

const toBase64Url = (bytes: Uint8Array) =>
	Buffer.from(bytes).toString("base64url");
const fromBase64Url = (value: string) =>
	new Uint8Array(Buffer.from(value, "base64url"));

async function storeChallenge(
	challenge: string,
	userId: string | null,
): Promise<string> {
	const now = Date.now();
	// Unanswered challenges are dropped as new ones are handed out.
	await db
		.delete(passkeyChallenges)
		.where(lt(passkeyChallenges.expiresAt, new Date(now).toISOString()));
	const id = crypto.randomUUID();
	await db.insert(passkeyChallenges).values({
		id,
		challenge,
		userId,
		expiresAt: new Date(now + CHALLENGE_TTL_MS).toISOString(),
	});
	return id;
}

/** Takes a challenge out (single use); null when unknown, expired or someone else's. */
async function takeChallenge(
	id: string,
	userId: string | null,
): Promise<string | null> {
	const [row] = await db
		.delete(passkeyChallenges)
		.where(
			and(
				eq(passkeyChallenges.id, id),
				gt(passkeyChallenges.expiresAt, new Date().toISOString()),
			),
		)
		.returning();
	if (!row || row.userId !== userId) return null;
	return row.challenge;
}

/**
 * Passkeys (#55): people add them in their settings once logged in by email, then log in with
 * one instead of waiting for the email. Server-only.
 */
export const passkeysService = {
	/** The person's passkeys, newest first (their settings). */
	async list(userId: string) {
		const rows = await db
			.select({
				id: passkeys.id,
				name: passkeys.name,
				createdAt: passkeys.createdAt,
				lastUsedAt: passkeys.lastUsedAt,
			})
			.from(passkeys)
			.where(eq(passkeys.userId, userId));
		return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	},

	/** Options for the browser to create a passkey for this person, and the challenge's id. */
	async registrationOptions(user: {
		id: string;
		email: string;
		name: string;
	}): Promise<{
		challengeId: string;
		options: PublicKeyCredentialCreationOptionsJSON;
	}> {
		const existing = await db
			.select({ id: passkeys.id, transports: passkeys.transports })
			.from(passkeys)
			.where(eq(passkeys.userId, user.id));
		if (existing.length >= MAX_PASSKEYS)
			throw new PasskeyError(t("core.passkeys.tooMany", { max: MAX_PASSKEYS }));
		const { rpID, rpName } = relyingParty();
		const options = await generateRegistrationOptions({
			rpName,
			rpID,
			userName: user.email,
			userDisplayName: user.name || user.email,
			userID: new TextEncoder().encode(user.id),
			attestationType: "none",
			excludeCredentials: existing.map((p) => ({
				id: p.id,
				transports: p.transports ?? undefined,
			})),
			// Discoverable, so the login needs no email address first.
			authenticatorSelection: {
				residentKey: "required",
				userVerification: "preferred",
			},
		});
		return {
			challengeId: await storeChallenge(options.challenge, user.id),
			options,
		};
	},

	/** Checks the browser's answer and stores the new passkey under `name`. */
	async register(
		userId: string,
		challengeId: string,
		response: RegistrationResponseJSON,
		name: string,
	): Promise<void> {
		const challenge = await takeChallenge(challengeId, userId);
		if (!challenge) throw new PasskeyError(t("core.passkeys.expired"));
		const { rpID, origin } = relyingParty();
		const result = await verifyRegistrationResponse({
			response,
			expectedChallenge: challenge,
			expectedOrigin: origin,
			expectedRPID: rpID,
		}).catch(() => null);
		if (!result?.verified)
			throw new PasskeyError(t("core.passkeys.notAccepted"));
		const { credential } = result.registrationInfo;
		await db.insert(passkeys).values({
			id: credential.id,
			userId,
			publicKey: toBase64Url(credential.publicKey),
			counter: credential.counter,
			transports: credential.transports ?? null,
			name: name.trim().slice(0, 60) || t("core.passkeys.defaultName"),
			createdAt: new Date().toISOString(),
		});
	},

	/** Options for the browser to log in with any passkey of this site. */
	async loginOptions(): Promise<{
		challengeId: string;
		options: PublicKeyCredentialRequestOptionsJSON;
	}> {
		const options = await generateAuthenticationOptions({
			rpID: relyingParty().rpID,
			userVerification: "preferred",
		});
		return {
			challengeId: await storeChallenge(options.challenge, null),
			options,
		};
	},

	/** Checks a login with a passkey and opens a session for its owner (7 days, like email). */
	async login(
		challengeId: string,
		response: AuthenticationResponseJSON,
		meta?: { ip?: string; userAgent?: string },
	): Promise<{ token: string; expiresAt: string }> {
		const challenge = await takeChallenge(challengeId, null);
		if (!challenge) throw new PasskeyError(t("core.passkeys.expired"));
		const [passkey] = await db
			.select()
			.from(passkeys)
			.where(eq(passkeys.id, response.id));
		if (!passkey) throw new PasskeyError(t("core.passkeys.unknown"));
		const { rpID, origin } = relyingParty();
		const result = await verifyAuthenticationResponse({
			response,
			expectedChallenge: challenge,
			expectedOrigin: origin,
			expectedRPID: rpID,
			credential: {
				id: passkey.id,
				publicKey: fromBase64Url(passkey.publicKey),
				counter: passkey.counter,
				transports: passkey.transports ?? undefined,
			},
		}).catch(() => null);
		if (!result?.verified)
			throw new PasskeyError(t("core.passkeys.notAccepted"));
		await db
			.update(passkeys)
			.set({
				counter: result.authenticationInfo.newCounter,
				lastUsedAt: new Date().toISOString(),
			})
			.where(eq(passkeys.id, passkey.id));
		return createSessionForUser(passkey.userId, meta);
	},

	/** Removes one of the person's own passkeys. */
	async remove(userId: string, id: string): Promise<boolean> {
		const removed = await db
			.delete(passkeys)
			.where(and(eq(passkeys.id, id), eq(passkeys.userId, userId)))
			.returning({ id: passkeys.id });
		return removed.length > 0;
	},
};
