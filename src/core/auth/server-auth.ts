import type {
	RequestEventAction,
	RequestEventCommon,
	RequestEventLoader,
} from "@qwik.dev/router";
import { eq } from "drizzle-orm";
import { emailAuthService } from "~/core/auth/email-auth.service";
/* Supabase auth removed: using DB-backed sessions only (local DB sessions are now authoritative) */
import { db } from "~/core/db/connection";
import { logins, sessions, users } from "~/core/db/schema";
import { formatCountry } from "~/core/i18n";
import { env } from "~/env";
import type { User } from "../db/schema";

/* Supabase configuration and fallback removed */

export type RequestEvent =
	| RequestEventLoader
	| RequestEventAction
	| RequestEventCommon;

export async function getServerSession(event: RequestEvent) {
	// Authoritative path: resolve the session from the HTTP-only cookie against
	// the DB. We deliberately do NOT trust any pre-set `sharedMap.session` value,
	// since that would let upstream code inject an unverified identity.
	const sessionToken = (event as any)?.cookie?.get?.("session")?.value;
	if (sessionToken) {
		// Find session row
		const rows = await db
			.select()
			.from(sessions)
			.where(eq(sessions.token, sessionToken));
		if (rows.length > 0) {
			const sess = rows[0] as any;
			// Check expiry
			if (new Date(sess.expiresAt) > new Date()) {
				// Fetch the associated user
				const userRows = await db
					.select()
					.from(users)
					.where(eq(users.id, sess.userId));
				if (userRows.length > 0) {
					const user = userRows[0] as any;
					// Attach the email of the linked login record (the viewer's own).
					let email: string | null = null;
					if (user.loginId) {
						const loginRows = await db
							.select()
							.from(logins)
							.where(eq(logins.id, user.loginId));
						if (loginRows.length > 0) email = loginRows[0].email;
					}
					return { ...user, email } as any;
				}
			}
		}
	}

	// No DB session found — not authenticated
	return null;
}

export async function getCurrentUserData(
	event: RequestEvent,
): Promise<(User & { email?: string | null }) | null> {
	const sessionUser = await getServerSession(event);

	if (!sessionUser) {
		return null;
	}

	// Prefer the local DB-backed user profile
	const local = await db
		.select()
		.from(users)
		.where(eq(users.id, sessionUser.id));
	if (local.length > 0) {
		const u = local[0] as any;
		// Resolve email via linked login if available
		let email: string | null = null;
		if (u.loginId) {
			const loginRows = await db
				.select()
				.from(logins)
				.where(eq(logins.id, u.loginId));
			if (loginRows.length > 0) email = loginRows[0].email;
		}

		return {
			id: u.id,
			name: u.name,
			familyName: u.familyName,
			email,
			city: u.city,
			countryCode: u.countryCode,
			country: formatCountry(u.countryCode),
			longitude: u.longitude,
			latitude: u.latitude,
			birthPeriod: u.birthPeriod,
			sex: u.sex,
			profilePicture: u.profilePicture,
			profilePictureSmall: u.profilePictureSmall,
			createdAt: u.createdAt,
			updatedAt: u.updatedAt,
		} as any;
	}

	// No local profile found
	return null;
}

export async function requireAuth(event: RequestEvent) {
	const user = await getServerSession(event);

	if (!user) {
		throw event.redirect(302, "/login");
	}

	return user;
}

/**
 * Signs the visitor in as the owner of `email` (creating the account on first use) and sets
 * the session cookie. Only for a single-use token the caller already checked and that was
 * mailed to exactly that address (an event team invitation), the same proof as a magic link.
 * Returns the user id.
 */
export async function signInVerifiedEmail(
	event: RequestEvent,
	email: string,
): Promise<string> {
	const headers = event.request.headers;
	const result = await emailAuthService.signInVerifiedEmail(email, {
		ip:
			headers.get("x-forwarded-for") ||
			headers.get("cf-connecting-ip") ||
			headers.get("x-real-ip") ||
			undefined,
		userAgent: headers.get("user-agent") || undefined,
	});
	event.cookie.set("session", result.session.token, {
		httpOnly: true,
		secure: env.isProduction,
		sameSite: "Strict",
		path: "/",
		expires: new Date(result.session.expiresAt),
	});
	return result.userId;
}

/** Deletes the session row for a session cookie token (logout). */
export async function deleteSession(token: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.token, token));
}
