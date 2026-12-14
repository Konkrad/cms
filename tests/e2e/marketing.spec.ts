/**
 * Marketing page (root admins): a piece is checked against the formats it is ticked for, then
 * listed with one chip per format; notes written on their own show in the same list.
 */
import { expect, openDb, requireModules, test } from "../fixtures";

requireModules("marketing");

const suffix = Date.now().toString(36);
const title = `Summer camp ${suffix}`;

test("an admin plans a piece in several formats", async ({
	adminPage: page,
}) => {
	// The piece goes before the admin fixture removes its author.
	try {
		await planPiece(page);
	} finally {
		const db = openDb();
		db.prepare("DELETE FROM marketing_pieces WHERE title = ?").run(title);
		db.close();
	}
});

async function planPiece(page: import("@playwright/test").Page) {
	await page.goto("/admin/root/marketing");
	await expect(page.getByRole("heading", { name: "Marketing" })).toBeVisible();
	await page.getByRole("button", { name: "New piece" }).click();
	await page.getByRole("textbox", { name: "Title" }).fill(title);
	await page
		.getByRole("textbox", { name: "Text", exact: true })
		.fill("Join us at the camp!");
	// A video is stored as uploaded, under the module's folder.
	await page.getByLabel("Choose a video").setInputFiles({
		name: "clip.mp4",
		mimeType: "video/mp4",
		buffer: Buffer.from("not really a video"),
	});
	await expect(page.locator('input[name="videoKey"]')).toHaveValue(
		/^public\/marketing\/videos\/[\w-]+\.mp4$/,
		{ timeout: 15_000 },
	);
	await page.getByTestId("format-website.note").getByRole("checkbox").check();
	// Without the n8n connection the social formats cannot be ticked.
	await expect(
		page.getByTestId("format-instagram.reel").getByRole("checkbox"),
	).toBeDisabled();
	await page.getByLabel("Publish", { exact: true }).selectOption("later");
	await page.getByLabel("Publish at").fill("2999-01-01T10:00");
	await page.getByRole("button", { name: "Save" }).click();

	const row = page.getByTestId("marketing-row").filter({ hasText: title });
	await expect(row).toContainText("Website note · planned", {
		timeout: 15_000,
	});

	// Editing: a website article needs a title, which the piece has.
	await row.getByRole("link", { name: "Edit" }).click();
	await expect(page).toHaveURL(/\?edit=/);
	await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(title);
	await page
		.getByTestId("format-website.article")
		.getByRole("checkbox")
		.check();
	await page.getByRole("textbox", { name: "Text", exact: true }).fill("");
	// The saved time is shown as such.
	await expect(page.getByLabel("Publish", { exact: true })).toHaveValue(
		"later",
	);
	await page.getByRole("button", { name: "Save" }).click();
	await expect(page.getByText("Website note needs a text.")).toBeVisible({
		timeout: 15_000,
	});
}
