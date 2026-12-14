import { component$ } from "@qwik.dev/core";
import { routeAction$, routeLoader$, z, zod$ } from "@qwik.dev/router";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { emailAuthService } from "~/core/auth/email-auth.service";
import { PasskeyLogin } from "~/core/auth/passkeys/PasskeyLogin";
import { PasskeyError, passkeysService } from "~/core/auth/passkeys.service";
import { RateLimiter } from "~/core/auth/rate-limit";
// Using email-based auth (magic link + OTP) instead of the old password-based auth
import { getServerSession } from "~/core/auth/server-auth";
import { t } from "~/core/i18n";
import { env } from "~/env";
import { LoginView } from "~theme/routes/login/LoginView";

/**
 * Shared, process-lifetime limiter throttling how often login emails can be
 * requested — per email address and per client IP — to prevent inbox flooding
 * and outbound-mail abuse.
 */
const loginLimiter = new RateLimiter();

/**
 * If already authenticated, redirect away from the login page.
 */
export const useCheckAuth = routeLoader$(async (event) => {
	const user = await getServerSession(event);
	if (user) {
		throw event.redirect(302, "/");
	}
	return null;
});

/**
 * Server action: send login email (magic link + OTP)
 */
export const useSendAction = routeAction$(async (data: any, event: any) => {
	const email = String(data?.email || "")
		.trim()
		.toLowerCase();
	if (!email || !/\S+@\S+\.\S+/.test(email)) {
		return { success: false, error: t("core.auth.invalidEmail") };
	}

	const ip =
		event.request.headers.get("x-forwarded-for") ||
		event.request.headers.get("cf-connecting-ip") ||
		event.request.headers.get("x-real-ip") ||
		"unknown";

	const emailCheck = loginLimiter.check(`email:${email}`, {
		limit: env.LOGIN_EMAIL_MAX_PER_WINDOW,
		windowMs: env.LOGIN_EMAIL_WINDOW_MINUTES * 60_000,
	});
	const ipCheck = loginLimiter.check(`ip:${ip}`, {
		limit: env.LOGIN_IP_MAX_PER_WINDOW,
		windowMs: env.LOGIN_IP_WINDOW_MINUTES * 60_000,
	});

	// Opportunistically drop aged-out keys so the in-memory map stays bounded.
	loginLimiter.prune(
		Math.max(env.LOGIN_EMAIL_WINDOW_MINUTES, env.LOGIN_IP_WINDOW_MINUTES) *
			60_000,
	);

	if (!emailCheck.allowed || !ipCheck.allowed) {
		// Generic message: don't reveal which limit tripped or whether the
		// account exists, preserving the flow's no-enumeration property.
		return {
			success: false,
			error: t("core.auth.tooManyRequests"),
		};
	}

	await emailAuthService.sendLoginEmail(email);
	return { success: true };
});

/**
 * Server action: verify OTP (POST from the login page)
 * On success: sets `session` cookie and redirects to / or /profile
 */
export const useVerifyAction = routeAction$(async (data: any, event: any) => {
	const email = String(data?.email || "").trim();
	const code = String(data?.code || "").trim();

	if (!email || !code) {
		return { success: false, error: t("core.auth.missingEmailOrCode") };
	}

	const ip =
		event.request.headers.get("x-forwarded-for") ||
		event.request.headers.get("cf-connecting-ip") ||
		event.request.headers.get("x-real-ip") ||
		undefined;
	const userAgent = event.request.headers.get("user-agent") || undefined;

	const result = await emailAuthService.verifyOtp(email, code, {
		ip,
		userAgent,
	});

	// Set HTTP-only session cookie
	event.cookie.set("session", result.session.token, {
		httpOnly: true,
		secure: env.isProduction,
		sameSite: "Strict",
		path: "/",
		expires: new Date(result.session.expiresAt),
	});

	// Redirect on success (server-side redirect)
	throw event.redirect(302, "/");
});

/**
 * Server action: options for logging in with a passkey (#55). Rate-limited per network address
 * like the login emails; each call stores a short-lived, single-use challenge.
 */
export const usePasskeyLoginOptions = routeAction$(async (_, event) => {
	const ip = clientIp(event) ?? "unknown";
	const check = loginLimiter.check(`passkey:${ip}`, {
		limit: env.LOGIN_IP_MAX_PER_WINDOW,
		windowMs: env.LOGIN_IP_WINDOW_MINUTES * 60_000,
	});
	if (!check.allowed)
		return event.fail(429, { message: t("core.auth.tooManyRequests") });
	return { success: true as const, ...(await passkeysService.loginOptions()) };
});

/** Server action: check the passkey's answer, then log its owner in like the email code does. */
export const usePasskeyLogin = routeAction$(
	async (data, event) => {
		let response: AuthenticationResponseJSON;
		try {
			response = JSON.parse(data.response);
		} catch {
			return event.fail(400, { message: t("core.passkeys.notAccepted") });
		}
		let session: { token: string; expiresAt: string };
		try {
			session = await passkeysService.login(data.challengeId, response, {
				ip: clientIp(event),
				userAgent: event.request.headers.get("user-agent") || undefined,
			});
		} catch (error) {
			if (error instanceof PasskeyError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		event.cookie.set("session", session.token, {
			httpOnly: true,
			secure: env.isProduction,
			sameSite: "Strict",
			path: "/",
			expires: new Date(session.expiresAt),
		});
		throw event.redirect(302, "/");
	},
	zod$({
		challengeId: z.string().uuid(),
		response: z.string().min(1).max(20_000),
	}),
);

function clientIp(event: {
	request: { headers: Headers };
}): string | undefined {
	return (
		event.request.headers.get("x-forwarded-for") ||
		event.request.headers.get("cf-connecting-ip") ||
		event.request.headers.get("x-real-ip") ||
		undefined
	);
}

export default component$(() => {
	const sendAction = useSendAction();
	const verifyAction = useVerifyAction();
	return (
		<LoginView sendAction={sendAction} verifyAction={verifyAction}>
			<PasskeyLogin
				q:slot="passkey"
				optionsAction={usePasskeyLoginOptions()}
				loginAction={usePasskeyLogin()}
			/>
		</LoginView>
	);
});
