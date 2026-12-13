/**
 * An event's admin tabs (proposal A, 2026-12): Sign-up holds how people sign up and the
 * tickets (none shown when people sign up on the organiser's own site), Photos appears once the
 * event has started, and Details is only what the event is.
 */
import sharp from "sharp";
import {
	createTestEventWithProduct,
	createUserSession,
	expect,
	openDb,
	requireModules,
	test,
} from "../fixtures";

requireModules("events");

test("the sign-up setting is saved on the Sign-up tab and hides tickets for the organiser's site", async ({
	adminPage: page,
}) => {
	const owner = createUserSession("user");
	const event = createTestEventWithProduct({
		ownerId: owner.userId,
		isFuture: true,
	});
	try {
		await page.goto(`/admin/root/events/${event.eventId}/signup`);
		await expect(page.getByTestId("inventory-group")).toHaveCount(1);
		// Details no longer asks how people sign up.
		await page.goto(`/admin/root/events/${event.eventId}/details`);
		await expect(page.locator('select[name="signupType"]')).toHaveCount(0);
		// Its three sections still save as one form (back to the events list).
		// Ready once the date widget shows the stored start.
		await expect(page.getByPlaceholder("Select start date")).not.toHaveValue(
			"",
			{ timeout: 10_000 },
		);
		// The page wakes up on the first interaction and may put a typed value back once:
		// type until the fields keep what was typed.
		const title = page.locator('input[name="title"]');
		const address = page.locator('input[name="address"]');
		const meeting = page.locator('input[name="onlineUrl"]');
		// The reset can also land just before the click (slow CI), so retry fill and save together.
		await expect(async () => {
			await title.fill("Renamed event");
			// The fixture is online: no address, a meeting link.
			if (await address.count()) await address.fill("Town hall");
			if (await meeting.count()) await meeting.fill("https://example.org/meet");
			await page.waitForTimeout(300);
			await expect(title).toHaveValue("Renamed event", { timeout: 500 });
			await page.getByRole("button", { name: "Update Event" }).click();
			await expect(page).toHaveURL(/\/admin\/root\/events$/, {
				timeout: 5_000,
			});
		}).toPass({ timeout: 30_000 });
		expect(
			(
				openDb()
					.prepare("SELECT title FROM events WHERE id = ?")
					.get(event.eventId) as { title: string }
			).title,
		).toBe("Renamed event");

		await page.goto(`/admin/root/events/${event.eventId}/signup`);
		const form = page.getByTestId("event-signup-form");
		await form.locator('select[name="signupType"]').selectOption("external");
		await form
			.locator('input[name="externalUrl"]')
			.fill("https://example.org/sign-up");
		await form.getByRole("button", { name: "Save" }).click();
		await expect(form.getByText("Saved.")).toBeVisible();
		await page.reload();
		await expect(page.getByTestId("signup-no-tickets")).toBeVisible();
		await expect(page.getByTestId("inventory-group")).toHaveCount(0);
		const row = openDb()
			.prepare("SELECT signup_type, external_url FROM events WHERE id = ?")
			.get(event.eventId) as { signup_type: string; external_url: string };
		expect(row).toEqual({
			signup_type: "external",
			external_url: "https://example.org/sign-up",
		});
	} finally {
		event.cleanup();
		owner.cleanup();
	}
});

test("the Photos tab is always there; uploads open once the event has started", async ({
	adminPage: page,
}) => {
	const owner = createUserSession("user");
	const upcoming = createTestEventWithProduct({
		ownerId: owner.userId,
		isFuture: true,
	});
	const past = createTestEventWithProduct({
		ownerId: owner.userId,
		isFuture: false,
	});
	try {
		await page.goto(`/admin/root/events/${upcoming.eventId}/overview`);
		await expect(page.getByRole("link", { name: "Sign-up" })).toBeVisible();
		await page.getByRole("link", { name: "Photos", exact: true }).click();
		await expect(page).toHaveURL(/\/photos$/);
		await expect(page.getByTestId("photos-not-yet")).toContainText(
			"Photos can be uploaded here from",
		);
		await expect(page.getByText("No photos yet.")).toHaveCount(0);

		await page.goto(`/admin/root/events/${past.eventId}/overview`);
		await page.getByRole("link", { name: "Photos", exact: true }).click();
		await expect(page).toHaveURL(/\/photos$/);
		await expect(page.getByText("No photos yet.")).toBeVisible();
	} finally {
		upcoming.cleanup();
		past.cleanup();
		owner.cleanup();
	}
});

test("New event has the same sections as Details, plus Sign-up; with tickets it opens the Sign-up tab", async ({
	adminPage: page,
}) => {
	const title = `Created online ${Date.now()}`;
	try {
		await page.goto("/admin/root/events/new");
		await expect(page.getByRole("heading", { level: 2 })).toHaveText([
			"Content",
			"When and where",
			"Sign-up",
			"Visibility",
		]);
		const start = page.getByPlaceholder("Select start date");
		// Ready once the date widget is on the field (empty for a new event).
		await expect
			.poll(() => start.evaluate((el) => "_flatpickr" in el), {
				timeout: 10_000,
			})
			.toBe(true);
		// The page wakes up on the first interaction and may put a typed value back once.
		const titleInput = page.locator('input[name="title"]');
		await expect(async () => {
			await titleInput.fill(title);
			await page.waitForTimeout(300);
			await expect(titleInput).toHaveValue(title, { timeout: 500 });
		}).toPass({ timeout: 10_000 });
		// The description is rich text: typed into the editor, sent through a hidden field.
		await page.locator('[contenteditable="true"]').first().click();
		await page.keyboard.type("Talks and questions.");
		await expect(page.locator('input[name="body"]')).toHaveValue(
			/Talks and questions\./,
		);
		await start.evaluate((el) => {
			const when = new Date();
			when.setDate(when.getDate() + 30);
			// biome-ignore lint/suspicious/noExplicitAny: flatpickr's instance on its input
			(el as any)._flatpickr.setDate(when, true);
		});
		await page.locator('select[name="locationType"]').selectOption("online");
		await expect(page.locator('input[name="address"]')).toHaveCount(0);
		await page
			.locator('input[name="onlineUrl"]')
			.fill("https://example.org/meet");
		await page.locator('select[name="signupType"]').selectOption("tickets");
		await page.getByRole("button", { name: "Create Event" }).click();
		await expect(page).toHaveURL(
			/\/admin\/root\/events\/[^/]+\/signup\?choice=tickets$/,
			{
				timeout: 15_000,
			},
		);
		await expect(
			page
				.getByTestId("event-signup-form")
				.locator('select[name="signupType"]'),
		).toHaveValue("tickets");
		await expect(page.getByTestId("new-inventory-group")).toBeVisible();
		const row = openDb()
			.prepare(
				"SELECT location_type, address, online_url, signup_type FROM events WHERE title = ?",
			)
			.get(title);
		const { body } = openDb()
			.prepare("SELECT body FROM events WHERE title = ?")
			.get(title) as { body: string };
		expect(body).toMatch(/<p[^>]*>Talks and questions\.<\/p>/);
		expect(row).toEqual({
			location_type: "online",
			address: null,
			online_url: "https://example.org/meet",
			signup_type: "standard",
		});
	} finally {
		openDb().prepare("DELETE FROM events WHERE title = ?").run(title);
	}
});

test("Details: a picture is replaced by choosing a file on it, and can be removed", async ({
	adminPage: page,
}) => {
	const owner = createUserSession("user");
	const event = createTestEventWithProduct({
		ownerId: owner.userId,
		isFuture: true,
	});
	const db = openDb();
	db.prepare(
		"UPDATE events SET image1 = 'public/events/old-left.webp', image2 = 'public/events/old-right.webp' WHERE id = ?",
	).run(event.eventId);
	// Big enough for the crop editor.
	const png = await sharp({
		create: { width: 200, height: 200, channels: 3, background: "#6495ed" },
	})
		.png()
		.toBuffer();
	try {
		await page.goto(`/admin/root/events/${event.eventId}/details`);
		const pictures = page.getByTestId("image-uploader");
		await expect(pictures).toHaveCount(2);
		await expect(pictures.first()).toHaveAttribute("data-ready", "true", {
			timeout: 10_000,
		});
		// No separate drop box: the current picture is the target.
		await expect(page.locator(".uppy-Dashboard:visible")).toHaveCount(0);
		await expect(pictures.first()).toHaveAccessibleName(
			"Click or drop an image to replace it",
		);

		// Replace the left one: the crop editor opens, then the new picture shows in its place.
		await page.locator('input[type="file"]').first().setInputFiles({
			name: "new.png",
			mimeType: "image/png",
			buffer: png,
		});
		await page.getByRole("button", { name: "Confirm Crop" }).click();
		await expect(
			page.getByText("Image ready — will be uploaded on save."),
		).toBeVisible();
		// Remove the right one.
		await page.getByRole("button", { name: "Remove image" }).nth(1).click();
		await expect(pictures.nth(1)).toHaveAccessibleName(
			"Drop an image here or click to choose",
		);

		// The fixture is an online event without its meeting link yet.
		await page
			.locator('input[name="onlineUrl"]')
			.fill("https://example.org/meet");
		await page.getByRole("button", { name: "Update Event" }).click();
		await expect(page).toHaveURL(/\/admin\/root\/events$/, {
			timeout: 15_000,
		});
		const row = db
			.prepare("SELECT image1, image2 FROM events WHERE id = ?")
			.get(event.eventId) as { image1: string; image2: string | null };
		expect(row.image1).toMatch(/^public\/events\/.+\.webp$/);
		expect(row.image1).not.toBe("public/events/old-left.webp");
		expect(row.image2).toBeNull();
	} finally {
		event.cleanup();
		owner.cleanup();
	}
});
