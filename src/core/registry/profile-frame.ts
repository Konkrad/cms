import type { ProfileFrameData } from "~/contracts/home";
import { buildProfileUrl } from "~/core/users/format";
import { activeUserMenuLinks } from "./manifests";

/**
 * The frame of the viewer's own pages (home, the active modules' personal pages such as
 * "My tickets", settings): one tab each, and their profile page as members see it. Server-only.
 */
export function profileFrame(user: {
	id: string;
	name: string;
	familyName: string;
}): ProfileFrameData {
	return {
		profilePageUrl: buildProfileUrl(user),
		moduleTabs: activeUserMenuLinks.map(({ label, url }) => ({ label, url })),
	};
}
