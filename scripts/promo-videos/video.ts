import path from "node:path";
import { fileURLToPath } from "node:url";
import type { BrowserContext, Page, TestInfo } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Where the finished recordings go, one `<spec name>.webm` each. */
export const VIDEOS_DIR = path.join(__dirname, "output", "videos");

/**
 * Closes the recording context and saves its video as `<spec name>.webm` (e.g.
 * `events-admin-flow.webm` for `events-admin-flow.spec.ts`). A feature note's `video:` names
 * a recording by that name. A failed run saves its video too (for looking into it); the
 * workflow keeps the videos only when every recording passed.
 */
export async function closeAndSaveVideo(
	ctx: BrowserContext,
	page: Page,
	testInfo: TestInfo,
): Promise<void> {
	const video = page.video();
	await ctx.close();
	if (!video) return;
	const name = path.basename(testInfo.file).replace(/\.spec\.ts$/, "");
	await video.saveAs(path.join(VIDEOS_DIR, `${name}.webm`));
}
