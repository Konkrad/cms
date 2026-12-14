/** Core → theme data contract for the donation page (`/donate`, src/modules/donations). */

import type { useDonate } from "~/modules/donations/actions";
import type { donatePage } from "~/modules/donations/pages";

export type DonateData = Awaited<ReturnType<typeof donatePage.load>>;

export type DonateAction = ReturnType<typeof useDonate>;
