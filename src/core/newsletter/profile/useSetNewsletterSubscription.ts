import { routeAction$, z, zod$ } from "@qwik.dev/router";
import { requireAuth } from "~/core/auth/server-auth";
import { newsletterService } from "~/core/newsletter/newsletter.service";

/**
 * Opts the logged-in person in or out of the newsletter (#40, their settings). Re-export it
 * from the route via a RELATIVE path (see useUpdateName.ts for the production-build reason).
 */
export const useSetNewsletterSubscription = routeAction$(
	async (data, event) => {
		const user = await requireAuth(event);
		await newsletterService.setSubscribed(user.id, data.subscribed === "true");
		return { success: true };
	},
	zod$({ subscribed: z.enum(["true", "false"]) }),
);
