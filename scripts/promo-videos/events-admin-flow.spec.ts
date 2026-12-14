import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Locator, Page } from "@playwright/test";
import { createDbSession, getUserIdByEmail, test } from "../../tests/fixtures";
import {
	glideClick,
	glideFill,
	injectCursor,
	smoothScrollIntoView,
} from "./cursor";
import { beat } from "./pace";
import { closeAndSaveVideo } from "./video";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** A field of a dialog or form by its visible label (required ones end in "*"). */
function fieldByLabel(scope: Page | Locator, label: string) {
	const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return scope.getByLabel(new RegExp(`^${escaped}\\*?$`));
}

/**
 * A fixed Nominatim answer for the venue: the address search runs in the browser, and a
 * recording should neither depend on nor load OpenStreetMap's public service (its usage
 * policy asks automated clients not to).
 */
const PALM_HOUSE = [
	{
		lat: "48.1857",
		lon: "16.3036",
		display_name:
			"Palm House, Schönbrunner Schlosspark, Hietzing, Vienna, 1130, Austria",
		address: { city: "Vienna", country: "Austria", country_code: "at" },
	},
];

// Real free-to-use event photos (Unsplash License) so the recording shows a
// realistic reunion-dinner scene instead of a solid-color placeholder.
const EVENT_PHOTOS = [
	"fixtures/event-photo-1.jpg", // rooftop group toasting drinks
	"fixtures/event-photo-2.jpg", // friends group selfie outdoors
].map((p) => fs.readFileSync(path.join(__dirname, p)));

// Records: an admin creates an event, types a venue into the location
// autocomplete and picks its suggestion (a fixed Nominatim answer, see
// PALM_HOUSE), and adds a ticket group with a paid ticket on its Sign-up tab. events-member-flow.spec.ts picks up this exact event
// afterwards — run this spec first (default alphabetical order does this).
// Not a CI test — run standalone via `npm run promo-videos` (see
// playwright.promo.config.ts). Requires the promo DB to be seeded first via
// `npm run db:seed:promo -- --fresh` (the webServer command does this).
// Re-run after UI changes to the event-creation/products screens to refresh
// the clip.
const EVENT_TITLE = "Class of 2016 Reunion Dinner";
const PRODUCT_NAME = "Reunion Dinner Ticket";

test("admin creates and prices the reunion dinner", async ({
	browser,
}, testInfo) => {
	const priyaId = getUserIdByEmail("priya.kapoor@example.com");
	if (!priyaId) {
		throw new Error(
			"Priya Kapoor not found — run `npm run db:seed:promo -- --fresh` before recording.",
		);
	}
	const { sessionToken } = createDbSession(priyaId);

	// A manually-created context doesn't inherit the project's `use.video`
	// config the way the built-in `page` fixture does — record explicitly.
	const ctx = await browser.newContext({
		// A manually-created context also doesn't inherit the project's
		// `use.viewport` — leaving it unset defaults to 1280x720, which then
		// mismatches recordVideo.size below and makes Playwright scale/letterbox
		// the capture with grey padding bars.
		viewport: { width: 1100, height: 750 },
		// The venue is in Vienna: times are typed and shown in its time zone.
		timezoneId: "Europe/Vienna",
		recordVideo: {
			dir: testInfo.outputDir,
			size: { width: 1100, height: 750 },
		},
	});
	await ctx.addCookies([
		{
			name: "session",
			value: sessionToken,
			domain: "localhost",
			path: "/",
			httpOnly: true,
			secure: false,
			sameSite: "Strict",
		},
	]);
	const page = await ctx.newPage();
	await injectCursor(page);

	await page.route("https://nominatim.openstreetmap.org/**", (route) =>
		route.fulfill({ json: PALM_HOUSE }),
	);

	try {
		await page.goto("/admin/root/events/new");
		await beat(page);

		await glideFill(
			page,
			page.getByPlaceholder("e.g. Monthly Community Meetup"),
			EVENT_TITLE,
		);
		await beat(page, 600);
		// The description is a rich-text editor: click into it and type.
		const editor = page.locator('[contenteditable="true"]').first();
		await glideClick(page, editor);
		await page.keyboard.type(
			"An evening of reconnecting with old classmates over dinner at Vienna's historic Palm House: catering and a photographer on site.",
			{ delay: 12 },
		);
		await beat(page, 600);

		// Two square images, each cropped in the uploader's editor before upload.
		const fileInputs = page.locator('input[type="file"]');
		for (let i = 0; i < 2; i++) {
			await fileInputs.nth(i).setInputFiles({
				name: `event-photo-${i + 1}.jpg`,
				mimeType: "image/jpeg",
				buffer: EVENT_PHOTOS[i],
			});
			await beat(page, 800);
			await glideClick(
				page,
				page.locator('button:has-text("Confirm Crop")').first(),
			);
			await beat(page, 600);
		}

		// The date field is a flatpickr calendar: drive its own API (its month
		// dropdown and time spinners are flaky by hand); the field still shows the
		// formatted value on camera.
		const startInput = page.getByPlaceholder("Select start date");
		await glideClick(page, startInput);
		await beat(page, 400);
		// 20 September of the coming year, 18:00 in the page's (Vienna's) time zone.
		const year = new Date().getFullYear() + 1;
		await page.evaluate((y) => {
			const input = document.querySelector<HTMLInputElement>(
				'input[placeholder="Select start date"]',
			);
			// biome-ignore lint/suspicious/noExplicitAny: flatpickr attaches its instance as an untyped property
			(input as any)?._flatpickr?.setDate(new Date(y, 8, 20, 18, 0), true);
		}, year);
		await page.keyboard.press("Escape");
		await beat(page, 600);

		const addressInput = page.getByPlaceholder("Start typing an address...");
		await glideFill(page, addressInput, "Palmenhaus Schönbrunn");
		await page.waitForSelector("text=Palm House", { timeout: 10_000 });
		await beat(page, 500);
		await glideClick(page, page.locator("text=Palm House").first());
		await beat(page, 800);

		const signup = page.getByLabel("How people sign up");
		await smoothScrollIntoView(page, signup);
		await glideClick(page, signup);
		await signup.selectOption("tickets");
		await beat(page, 800);

		await glideClick(page, page.locator('button:has-text("Create Event")'));
		// An event with tickets opens on its Sign-up tab, to add the tickets.
		await page.waitForURL(/\/admin\/root\/events\/[^/]+\/signup/, {
			timeout: 15_000,
		});
		await beat(page, 1500);

		// A ticket group (the places) and a paid ticket in it.
		await glideClick(page, page.getByTestId("new-inventory-group"));
		let dialog = page.getByRole("dialog");
		await beat(page, 600);
		await glideFill(page, fieldByLabel(dialog, "Group Name"), "Dinner");
		await glideFill(page, fieldByLabel(dialog, "Max Capacity"), "80");
		await beat(page, 600);
		await glideClick(
			page,
			dialog.getByRole("button", { name: "Create Group" }),
		);
		await dialog.waitFor({ state: "hidden" });
		await beat(page, 1200);

		await glideClick(page, page.getByTestId("add-product").first());
		dialog = page.getByRole("dialog");
		await beat(page, 600);
		await glideFill(page, fieldByLabel(dialog, "Product Name"), PRODUCT_NAME);
		await beat(page, 400);
		await glideFill(page, fieldByLabel(dialog, "Price (EUR)"), "65");
		await beat(page, 400);
		await glideFill(
			page,
			fieldByLabel(dialog, "Max Quantity per Purchase"),
			"4",
		);
		await beat(page, 800);
		await glideClick(
			page,
			dialog.getByRole("button", { name: "Create Product" }),
		);
		await dialog.waitFor({ state: "hidden" });
		await page.getByText(PRODUCT_NAME).first().waitFor();
		await beat(page, 1800);
	} finally {
		await closeAndSaveVideo(ctx, page, testInfo);
	}
});
