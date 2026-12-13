/**
 * An event's Sign-up tab: a new inventory group and a new ticket type (product) are both added
 * in a dialog on the tab (admin-ui skill, "Page or dialog"); the dialog closes and the new
 * group or product shows in place. A refusal keeps the dialog open with the reason.
 */
import {
	confirmInDialog,
	createTestEventWithProduct,
	createUserSession,
	expect,
	openDb,
	requireModules,
	test,
} from "../fixtures";

requireModules("events");

test("inventory groups and products are added in dialogs on the Sign-up tab", async ({
	adminPage: page,
}) => {
	const owner = createUserSession("user");
	const event = createTestEventWithProduct({
		ownerId: owner.userId,
		isFuture: true,
	});
	const suffix = Date.now().toString(36);
	try {
		await page.goto(`/admin/root/events/${event.eventId}/signup`);

		// A new group, in a dialog.
		await page.getByTestId("new-inventory-group").click();
		// The open dialog (a closed one keeps a hidden copy of its fields in the page).
		const groupForm = page.getByRole("dialog");
		await groupForm.locator("#group-name").fill(`Workshops ${suffix}`);
		await groupForm.locator("#group-capacity").fill("20");
		await groupForm.getByRole("button", { name: "Create Group" }).click();
		await expect(groupForm).toBeHidden();
		const group = page
			.getByTestId("inventory-group")
			.filter({ hasText: `Workshops ${suffix}` });
		await expect(group).toBeVisible();

		// A product in that group, in its own dialog; a refusal keeps it open.
		await group.getByTestId("add-product").click();
		const productForm = page.getByRole("dialog");
		// Each field is sent once (no hidden copy of a closed dialog inside the form).
		await expect
			.poll(() =>
				productForm
					.locator("form")
					.evaluate(
						(form: HTMLFormElement) =>
							[...form.elements].filter(
								(e) => (e as HTMLInputElement).name === "name",
							).length,
					),
			)
			.toBe(1);
		await productForm.locator("#product-name").fill(`Morning slot ${suffix}`);
		await productForm.locator("#product-price").fill("-1");
		await productForm.locator("#product-max-quantity").fill("0");
		await productForm.locator("form").evaluate((form) => {
			form.setAttribute("novalidate", "");
		});
		await productForm.getByRole("button", { name: "Create Product" }).click();
		await expect(productForm.getByRole("alert")).toContainText(
			"Price cannot be negative",
		);
		await productForm.locator("#product-price").fill("15");
		await productForm.getByRole("button", { name: "Create Product" }).click();
		await expect(productForm).toBeHidden();
		await expect(group).toContainText(`Morning slot ${suffix}`);
	} finally {
		event.cleanup();
		owner.cleanup();
	}
});

test("a group's places and sale dates are changed in its Edit dialog, never below the places taken", async ({
	adminPage: page,
}) => {
	const owner = createUserSession("user");
	const event = createTestEventWithProduct({
		ownerId: owner.userId,
		isFuture: true,
	});
	openDb()
		.prepare("UPDATE products SET sold_quantity = 3 WHERE id = ?")
		.run(event.productId);
	try {
		await page.goto(`/admin/root/events/${event.eventId}/signup`);
		const group = page.getByTestId("inventory-group").first();
		await group.getByTestId("edit-inventory-group").click();
		const dialog = page.getByRole("dialog");
		const places = dialog.locator('input[name="maxCapacity"]');
		await places.fill("2");
		await dialog.getByRole("button", { name: "Save" }).click();
		await expect(dialog.getByRole("alert")).toContainText(
			"3 places are already taken",
		);

		await places.fill("40");
		await dialog
			.locator('input[name="salesStartDate"]')
			.fill("2030-05-01T09:00");
		await dialog.getByRole("button", { name: "Save" }).click();
		await expect(dialog).toBeHidden();
		await expect(group.getByTestId("group-places")).toContainText(
			"3 of 40 places taken",
		);
		const row = openDb()
			.prepare(
				"SELECT max_capacity, sales_start_date FROM inventory_groups WHERE event_id = ?",
			)
			.get(event.eventId) as { max_capacity: number; sales_start_date: string };
		expect(row.max_capacity).toBe(40);
		expect(new Date(row.sales_start_date).getFullYear()).toBe(2030);
	} finally {
		event.cleanup();
		owner.cleanup();
	}
});

test("RSVP or tickets: unsold tickets can be removed to go back to RSVP, sold ones cannot", async ({
	adminPage: page,
}) => {
	const owner = createUserSession("user");
	const unsold = createTestEventWithProduct({
		ownerId: owner.userId,
		isFuture: true,
	});
	const sold = createTestEventWithProduct({
		ownerId: owner.userId,
		isFuture: true,
	});
	openDb()
		.prepare("UPDATE products SET sold_quantity = 1 WHERE id = ?")
		.run(sold.productId);
	try {
		const choice = (p: typeof page) =>
			p.getByTestId("event-signup-form").locator('select[name="signupType"]');

		// Sold: RSVP cannot be picked.
		await page.goto(`/admin/root/events/${sold.eventId}/signup`);
		await expect(choice(page)).toHaveValue("tickets");
		await expect(choice(page).locator('option[value="rsvp"]')).toBeDisabled();

		// Unsold: RSVP, and Save asks before removing the tickets.
		await page.goto(`/admin/root/events/${unsold.eventId}/signup`);
		await expect(choice(page)).toHaveValue("tickets");
		// The page wakes up on the first interaction: pick until it shows what RSVP removes.
		await expect(async () => {
			await choice(page).selectOption("tickets");
			await choice(page).selectOption("rsvp");
			await expect(page.getByText("Going back to RSVP removes")).toBeVisible({
				timeout: 500,
			});
		}).toPass({ timeout: 10_000 });
		await expect(async () => {
			await page.getByTestId("save-signup").click();
			await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
		}).toPass({ timeout: 10_000 });
		await confirmInDialog(page);
		await expect(page.getByText("Saved.")).toBeVisible();
		await expect(page.getByTestId("inventory-group")).toHaveCount(0);
		expect(
			openDb()
				.prepare(
					"SELECT COUNT(*) AS n FROM inventory_groups WHERE event_id = ?",
				)
				.get(unsold.eventId),
		).toEqual({ n: 0 });

		// Tickets again: the ticket groups area is offered right away.
		await choice(page).selectOption("tickets");
		await expect(page.getByTestId("new-inventory-group")).toBeVisible();
	} finally {
		unsold.cleanup();
		sold.cleanup();
		owner.cleanup();
	}
});
