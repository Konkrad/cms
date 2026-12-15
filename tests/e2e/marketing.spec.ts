/**
 * Marketing page (root admins): a piece has one format and goes to several channels; the form
 * offers only the channels that take the format and checks what the format needs.
 */
import { expect, openDb, requireModules, test } from "../fixtures";

requireModules("marketing");

const suffix = Date.now().toString(36);
const title = `Summer camp ${suffix}`;

test("an admin plans a short video for several channels", async ({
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
	await page.getByRole("link", { name: "New piece" }).click();
	await expect(page).toHaveURL(/\/admin\/root\/marketing\/new$/);

	// A story is not offered on the website; a short video is.
	await page.getByTestId("format-story").click();
	await expect(page.getByTestId("channel-website")).toHaveCount(0);
	await expect(page.getByTestId("channel-instagram")).toContainText("A story");
	await page.getByTestId("format-short-video").click();
	await expect(page.getByTestId("channel-instagram")).toContainText("A reel");

	await page.getByRole("textbox", { name: /^Title/ }).fill(title);
	await page.getByRole("textbox", { name: "Caption" }).fill("Join us!");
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
	await page.getByTestId("channel-website").getByRole("checkbox").check();
	// Without the n8n connection the social channels cannot be ticked.
	await expect(
		page.getByTestId("channel-instagram").getByRole("checkbox"),
	).toBeDisabled();
	await page.getByLabel("Publish", { exact: true }).selectOption("later");
	await page.getByLabel("Publish at").fill("2999-01-01T10:00");
	await page.getByRole("button", { name: "Save" }).click();

	const row = page.getByTestId("marketing-row").filter({ hasText: title });
	await expect(row).toContainText("Short video", { timeout: 15_000 });
	await expect(row).toContainText("Website · planned");

	// Editing: a text update needs a text.
	await row.getByRole("link", { name: "Edit" }).click();
	await expect(page).toHaveURL(/\/admin\/root\/marketing\/[\w-]+\/edit$/);
	await expect(page.getByRole("textbox", { name: /^Title/ })).toHaveValue(
		title,
	);
	await expect(page.getByLabel("Publish", { exact: true })).toHaveValue(
		"later",
	);
	await page.getByTestId("format-text").click();
	await page.getByTestId("channel-website").getByRole("checkbox").check();
	await page.getByRole("textbox", { name: "Text", exact: true }).fill("");
	await page.getByRole("button", { name: "Save" }).click();
	await expect(page.getByText("Text update needs a text.")).toBeVisible({
		timeout: 15_000,
	});
}
