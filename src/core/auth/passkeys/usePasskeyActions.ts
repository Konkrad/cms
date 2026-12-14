import { routeAction$, z, zod$ } from "@qwik.dev/router";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { PasskeyError, passkeysService } from "~/core/auth/passkeys.service";
import { requireAuth } from "~/core/auth/server-auth";
import { t } from "~/core/i18n";

/**
 * The settings' passkey actions (#55): ask for options, add the passkey the browser created,
 * remove one. Re-export from the route via a RELATIVE path (see useUpdateName.ts).
 */
export const useAddPasskeyOptions = routeAction$(async (_, event) => {
	const user = await requireAuth(event);
	try {
		return {
			success: true as const,
			...(await passkeysService.registrationOptions({
				id: user.id,
				email: user.email ?? user.id,
				name: [user.name, user.familyName].filter(Boolean).join(" "),
			})),
		};
	} catch (error) {
		if (error instanceof PasskeyError)
			return event.fail(400, { message: error.message });
		throw error;
	}
});

export const useAddPasskey = routeAction$(
	async (data, event) => {
		const user = await requireAuth(event);
		let response: RegistrationResponseJSON;
		try {
			response = JSON.parse(data.response);
		} catch {
			return event.fail(400, { message: t("core.passkeys.notAccepted") });
		}
		try {
			await passkeysService.register(
				user.id,
				data.challengeId,
				response,
				data.name,
			);
		} catch (error) {
			if (error instanceof PasskeyError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		return { success: true };
	},
	zod$({
		challengeId: z.string().uuid(),
		response: z.string().min(1).max(20_000),
		name: z.string().max(60).default(""),
	}),
);

export const useRemovePasskey = routeAction$(
	async (data, event) => {
		const user = await requireAuth(event);
		if (!(await passkeysService.remove(user.id, data.id)))
			return event.fail(404, { message: t("core.passkeys.unknown") });
		return { success: true };
	},
	zod$({ id: z.string().min(1).max(512) }),
);
