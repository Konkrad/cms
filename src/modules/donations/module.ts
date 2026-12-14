import { defineModule } from "~/core";
import { donationsPages } from "./pages";

/**
 * Donations (#72): the donation page (`/donate`), where a logged-in person gives an amount of
 * their choice through the payment provider. The amount asked for at ticket checkout is core's
 * (`donations` in `~/core`), so it works without this module; the payments list in the admin
 * shows both.
 */
export const donationsModule = defineModule({
	id: "donations",
	pages: donationsPages,
	// Nothing to do on a status change: the payment row is the donation, and core sends the
	// receipt. The handlers exist so core accepts payments of this kind.
	payments: {
		donation: {
			onPaid: async () => {},
		},
	},
});
