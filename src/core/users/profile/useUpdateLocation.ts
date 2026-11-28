import { routeAction$, z, zod$ } from "@qwik.dev/router";
import { requireAuth } from "~/core/auth/server-auth";
import { isCountryCode, t } from "~/core/i18n";
import { usersService } from "~/core/users/users.service";

/**
 * Co-located server action for the themed `ProfileLocationEdit` widget
 * (`~theme/shared/ProfileLocationEdit/ProfileLocationEdit`) — re-export this
 * from any route that embeds it, via a RELATIVE import path (see
 * useUpdateName.ts for why).
 * e.g. export { useUpdateLocation } from "../../core/users/profile/useUpdateLocation";
 */
export const useUpdateLocation = routeAction$(
	async (data, event) => {
		const user = await requireAuth(event);
		await usersService.update(user.id, {
			city: data.city || null,
			countryCode: data.countryCode || null,
			latitude: data.latitude || null,
			longitude: data.longitude || null,
		});
		return { success: true };
	},
	zod$({
		city: z.string().optional(),
		// The country of residence as a code ("DE"), from the address lookup; empty = none.
		countryCode: z
			.string()
			.trim()
			.toUpperCase()
			.refine(
				(v) => v === "" || isCountryCode(v),
				t("core.requirements.location.invalidCountry"),
			)
			.optional(),
		latitude: z.string().optional(),
		longitude: z.string().optional(),
	}),
);
