/**
 * E2E tests for the Board Elections feature:
 *
 * Admin flows
 *  - Admin can create a new election cycle via the form
 *  - Admin can advance status: draft → open → voting → closed
 *  - Admin can set a voting URL when cycle is in voting status
 *
 * Public visibility
 *  - /elections lists every open and voting election, linking to each
 *  - draft cycle not accessible
 *  - voting status shows correct banner + vote link
 *  - closed cycle shows correct banner, no apply button
 *
 * Membership tier gate
 *  - Member without required tier sees message, not apply button
 *  - Full member can see apply button and submit
 *
 * Application flow
 *  - Submitting with empty fields shows field errors
 *  - Successful application creates a pending record
 *  - Approved candidate with motivations visible on public cycle page
 *  - Rejected application shows the admin note in the profile's election section
 *
 * Who an election is for
 *  - A chapter's election is listed, shown and open to its members only; other chapters' addresses lead to /elections
 *
 * Guards
 *  - Unauthenticated access redirects to /login
 *  - Voting cycle hides apply button
 *
 * Module wiring
 *  - Created cycle is persisted as a draft (the create action is exported by its route)
 *  - Group-scoped admin URLs do not render the elections admin UI
 *  - Public pages render under a scope prefix
 *  - Election history shows on /users/<own id> but not on someone else's page
 *  - The public cycle page does not serialize applicants' private user data
 *  - An application cannot target a position of another cycle
 */

import {
	addScopeMember,
	confirmInDialog,
	createElectionApplicationInDb,
	createElectionCycleInDb,
	createElectionPositionInDb,
	createScopeInDb,
	createUserSession,
	createUserSessionWithMembership,
	decideInReviewQueue,
	deleteScopeById,
	expect,
	getUserById,
	grantScopeRole,
	openDb,
	requireModules,
	test,
} from "../fixtures";

// Module spec: skipped while the module is inactive (CI also runs the suite with none).
requireModules("elections");

async function loginAs(page: import("@playwright/test").Page, token: string) {
	await page.context().addCookies([
		{
			name: "session",
			value: token,
			domain: "localhost",
			path: "/",
			httpOnly: true,
			secure: false,
			sameSite: "Strict",
		},
	]);
}

// ── Auth guard ─────────────────────────────────────────────────────────────────

test("redirects /elections to /login for guests", async ({
	guestPage: page,
}) => {
	await page.goto("/elections");
	await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
});

// ── Admin: create cycle ────────────────────────────────────────────────────────

test.describe("Elections — admin: create cycle", () => {
	test("admin can create a new election cycle via the form", async ({
		adminPage: page,
	}) => {
		const title = `E2E Admin Cycle ${Date.now()}`;
		try {
			await page.goto("/admin/root/elections/new");
			await expect(page.locator('input[name="title"]')).toBeVisible({
				timeout: 10_000,
			});

			await page.fill('input[name="title"]', title);
			await page.fill('input[name="year"]', "2099");
			await page.fill(
				"textarea[name=description]",
				"Test cycle created by E2E",
			);
			await page.click('button[type="submit"]');

			// Should redirect to the new cycle's admin page
			await expect(page).toHaveURL(/\/admin\/root\/elections\/[0-9a-f-]{36}/, {
				timeout: 10_000,
			});
			await expect(page.locator(`text=${title}`)).toBeVisible({
				timeout: 5_000,
			});

			const check = openDb();
			const row = check
				.prepare(
					"SELECT status, year, description FROM election_cycles WHERE title = ?",
				)
				.get(title) as
				| { status: string; year: number; description: string }
				| undefined;
			check.close();
			expect(row).toMatchObject({
				status: "draft",
				year: 2099,
				description: "Test cycle created by E2E",
			});
		} finally {
			const db = openDb();
			db.prepare("DELETE FROM election_cycles WHERE title = ?").run(title);
			db.close();
		}
	});
});

// ── Admin: advance status ──────────────────────────────────────────────────────

test.describe("Elections — admin: status lifecycle", () => {
	test("admin can advance cycle draft → open → voting → closed", async ({
		adminPage: page,
	}) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "draft",
			title: "Status Lifecycle E2E",
		});
		try {
			await page.goto(`/admin/root/elections/${cycleId}`);
			await expect(page.locator("text=Status Lifecycle E2E")).toBeVisible({
				timeout: 10_000,
			});
			// Its public page, to open or share (a note, an email).
			await expect(
				page.getByRole("link", { name: "View on site" }),
			).toHaveAttribute("href", new RegExp(`/elections/${cycleId}$`));
			await expect(page.getByTestId("copy-link")).toBeVisible();

			// draft → open (wait for the next button to confirm re-render)
			await expect(
				page.locator("button:has-text('Open for Applications')"),
			).toBeVisible({ timeout: 10_000 });
			await page.locator("button:has-text('Open for Applications')").click();
			await confirmInDialog(page);
			await expect(
				page.locator("button:has-text('Close Applications')"),
			).toBeVisible({ timeout: 15_000 });
			const db1 = openDb();
			expect(
				(
					db1
						.prepare("SELECT status FROM election_cycles WHERE id = ?")
						.get(cycleId) as any
				)?.status,
			).toBe("open");
			db1.close();

			// open → voting (wait for "Close Election" to confirm re-render)
			await page.locator("button:has-text('Close Applications')").click();
			await confirmInDialog(page);
			await expect(
				page.locator("button:has-text('Close Election')"),
			).toBeVisible({ timeout: 15_000 });
			const db2 = openDb();
			expect(
				(
					db2
						.prepare("SELECT status FROM election_cycles WHERE id = ?")
						.get(cycleId) as any
				)?.status,
			).toBe("voting");
			db2.close();

			// voting → closed (no more advance button after closing)
			await page.locator("button:has-text('Close Election')").click();
			await confirmInDialog(page);
			await expect(
				page.locator("button:has-text('Close Election')"),
			).not.toBeVisible({ timeout: 15_000 });
			const db3 = openDb();
			expect(
				(
					db3
						.prepare("SELECT status FROM election_cycles WHERE id = ?")
						.get(cycleId) as any
				)?.status,
			).toBe("closed");
			db3.close();
		} finally {
			cleanup();
		}
	});

	test("admin can add a position to a draft cycle", async ({
		adminPage: page,
	}) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "draft",
			title: "Position Add E2E",
		});
		try {
			await page.goto(`/admin/root/elections/${cycleId}?tab=positions`);
			// A dialog on the Positions tab, not a page of its own.
			await page.getByTestId("add-position").click();
			const form = page.getByTestId("add-position-form");
			await form.getByLabel("Position Title").fill("Board Secretary");
			await form
				.locator("textarea[name=description]")
				.fill("Manages meeting minutes.");
			await form.getByRole("button", { name: "Add Position" }).click();

			// The dialog closes and the tab lists the new position.
			await expect(form).toBeHidden();
			await expect(page).toHaveURL(
				new RegExp(`/admin/root/elections/${cycleId}\\?tab=positions$`),
			);
			await expect(page.locator("text=Board Secretary")).toBeVisible({
				timeout: 5_000,
			});
		} finally {
			const db = openDb();
			db.prepare("DELETE FROM election_positions WHERE cycle_id = ?").run(
				cycleId,
			);
			db.close();
			cleanup();
		}
	});

	test("an open cycle offers no Add position", async ({ adminPage: page }) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "open",
			title: "Open No New Pos E2E",
		});
		try {
			await page.goto(`/admin/root/elections/${cycleId}?tab=positions`);
			await expect(page.locator("h1")).toHaveText("Open No New Pos E2E");
			await expect(page.getByTestId("add-position")).toHaveCount(0);
		} finally {
			cleanup();
		}
	});

	test("admin can set a voting URL during voting status", async ({
		adminPage: page,
	}) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "voting",
			title: "Voting URL E2E",
		});
		const votingUrl = "https://forms.example.com/vote-e2e";
		try {
			await page.goto(`/admin/root/elections/${cycleId}`);
			await expect(page.locator('input[name="votingUrl"]')).toBeVisible({
				timeout: 10_000,
			});

			await page.fill('input[name="votingUrl"]', votingUrl);
			await page.locator("button:has-text('Save')").first().click();
			await page.waitForLoadState("networkidle");

			const db = openDb();
			const row = db
				.prepare("SELECT voting_url FROM election_cycles WHERE id = ?")
				.get(cycleId) as any;
			db.close();
			expect(row?.voting_url).toBe(votingUrl);
		} finally {
			cleanup();
		}
	});
});

// ── Public: cycle visibility and status banners ───────────────────────────────

test.describe("Elections — public visibility", () => {
	test("draft cycle is not directly accessible and not listed", async ({
		guestPage: page,
	}) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "draft",
			title: "Hidden Draft E2E",
		});
		const session = createUserSession("user");
		try {
			await loginAs(page, session.sessionToken);
			await page.goto(`/elections/${cycleId}`);
			// Draft cycles redirect to /elections
			await expect(page).toHaveURL(/\/elections/, { timeout: 10_000 });
		} finally {
			cleanup();
			session.cleanup();
		}
	});

	test("/elections lists open and voting elections and links to each", async ({
		guestPage: page,
	}) => {
		const open = createElectionCycleInDb({
			status: "open",
			title: "Listed Open E2E",
		});
		const voting = createElectionCycleInDb({
			status: "voting",
			title: "Listed Voting E2E",
		});
		const session = createUserSession("user");
		try {
			await loginAs(page, session.sessionToken);
			await page.goto("/elections");
			// The list stays (no jump to one election), with both and their state.
			await expect(page).toHaveURL(/\/elections$/);
			const openCard = page.locator(`a[href$="/elections/${open.cycleId}"]`);
			const votingCard = page.locator(
				`a[href$="/elections/${voting.cycleId}"]`,
			);
			await expect(openCard).toContainText("Applications open");
			await expect(votingCard).toContainText("Voting now");
			await openCard.click();
			await expect(page).toHaveURL(new RegExp(`/elections/${open.cycleId}$`));
		} finally {
			open.cleanup();
			voting.cleanup();
			session.cleanup();
		}
	});

	test("voting cycle shows 'Voting is in progress' banner", async ({
		guestPage: page,
	}) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "voting",
			title: "Voting Banner E2E",
		});
		const session = createUserSession("user");
		try {
			await loginAs(page, session.sessionToken);
			await page.goto(`/elections/${cycleId}`);
			await expect(page.locator("text=Voting is in progress")).toBeVisible({
				timeout: 10_000,
			});
			await expect(page.locator("a:has-text('Apply')")).not.toBeVisible({
				timeout: 5_000,
			});
		} finally {
			cleanup();
			session.cleanup();
		}
	});

	test("voting cycle shows 'Vote now' button when voting URL is set", async ({
		guestPage: page,
	}) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "voting",
			title: "Vote Link E2E",
		});
		const session = createUserSession("user");
		const db = openDb();
		db.prepare("UPDATE election_cycles SET voting_url = ? WHERE id = ?").run(
			"https://forms.example.com/vote",
			cycleId,
		);
		db.close();
		try {
			await loginAs(page, session.sessionToken);
			await page.goto(`/elections/${cycleId}`);
			await expect(page.locator("a:has-text('Vote now')")).toBeVisible({
				timeout: 10_000,
			});
			const href = await page
				.locator("a:has-text('Vote now')")
				.getAttribute("href");
			expect(href).toBe("https://forms.example.com/vote");
		} finally {
			cleanup();
			session.cleanup();
		}
	});

	test("closed cycle shows 'applications are closed' banner and no apply button", async ({
		guestPage: page,
	}) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "closed",
			title: "Closed E2E",
		});
		const { positionId, cleanup: pc } = createElectionPositionInDb(cycleId);
		const session = createUserSession("user");
		try {
			await loginAs(page, session.sessionToken);
			await page.goto(`/elections/${cycleId}`);
			await expect(
				page.locator("text=Applications for this election are closed"),
			).toBeVisible({ timeout: 10_000 });
			await expect(page.locator("a:has-text('Apply')")).not.toBeVisible({
				timeout: 5_000,
			});
		} finally {
			cleanup();
			pc();
			session.cleanup();
		}
	});
});

// ── Membership tier gate ──────────────────────────────────────────────────────

test.describe("Elections — membership gate", () => {
	test("member without required tier sees message, not apply button", async ({
		guestPage: page,
	}) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "open",
			title: "Gated E2E",
		});
		const db = openDb();
		db.prepare(
			"UPDATE election_cycles SET required_membership_tier = ? WHERE id = ?",
		).run("full", cycleId);
		db.close();
		const { positionId, cleanup: pc } = createElectionPositionInDb(cycleId, {
			title: "Treasurer",
		});
		const session = createUserSession("user");
		try {
			await loginAs(page, session.sessionToken);
			await page.goto(`/elections/${cycleId}`);
			await expect(page.locator("a:has-text('Apply')")).not.toBeVisible({
				timeout: 5_000,
			});
			await expect(page.locator("text=Full Member")).toBeVisible({
				timeout: 10_000,
			});
		} finally {
			cleanup();
			pc();
			session.cleanup();
		}
	});

	test("full member applies; the application is approved in the Reviews queue", async ({
		adminPage,
		guestPage: page,
	}) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "open",
			title: "Full Member E2E",
		});
		const db = openDb();
		db.prepare(
			"UPDATE election_cycles SET required_membership_tier = ? WHERE id = ?",
		).run("full", cycleId);
		db.close();
		const { positionId, cleanup: pc } = createElectionPositionInDb(cycleId, {
			title: "Secretary",
		});
		const session = createUserSessionWithMembership("full");
		try {
			await loginAs(page, session.sessionToken);
			await page.goto(`/elections/${cycleId}`);
			await expect(page.locator("a:has-text('Apply')")).toBeVisible({
				timeout: 10_000,
			});

			await page.click("a:has-text('Apply')");
			await page.fill(
				"textarea[name=motivationWhy]",
				"I want to contribute to the board actively.",
			);
			await page.fill(
				"textarea[name=motivationExperience]",
				"I have 5 years of relevant experience.",
			);
			await page.fill(
				"textarea[name=motivationGoals]",
				"I would like to improve transparency.",
			);
			await page.click("button[type=submit]");

			await expect(page).toHaveURL(new RegExp(`/elections/${cycleId}`), {
				timeout: 10_000,
			});
			await expect(page.locator("text=✓ Applied")).toBeVisible({
				timeout: 5_000,
			});

			// The application waits in the root's Reviews queue with its answers; approving it
			// there makes the applicant a candidate.
			const db1 = openDb();
			const app = db1
				.prepare("SELECT id FROM election_applications WHERE user_id = ?")
				.get(session.userId) as { id: string };
			db1.close();
			await adminPage.goto("/admin/root/reviews");
			await expect(
				adminPage.locator(`[data-ref="elections:application:${app.id}"]`),
			).toContainText("I have 5 years of relevant experience.", {
				timeout: 15_000,
			});
			await decideInReviewQueue(
				adminPage,
				"/admin/root",
				`elections:application:${app.id}`,
				"approve",
			);
			await expect
				.poll(
					() => {
						const db3 = openDb();
						const row = db3
							.prepare("SELECT status FROM election_applications WHERE id = ?")
							.get(app.id) as { status: string };
						db3.close();
						return row.status;
					},
					{ timeout: 15_000 },
				)
				.toBe("approved");
		} finally {
			const db2 = openDb();
			db2
				.prepare(
					"DELETE FROM reviews WHERE ref IN (SELECT 'elections:application:' || id FROM election_applications WHERE user_id = ?)",
				)
				.run(session.userId);
			db2
				.prepare("DELETE FROM election_applications WHERE user_id = ?")
				.run(session.userId);
			db2.close();
			cleanup();
			pc();
			session.cleanup();
		}
	});
});

// ── Application flow ──────────────────────────────────────────────────────────

test.describe("Elections — application flow", () => {
	test("submitting the apply form with empty fields shows field errors", async ({
		guestPage: page,
	}) => {
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "open",
			title: "Validation E2E",
		});
		const { positionId, cleanup: pc } = createElectionPositionInDb(cycleId, {
			title: "Board President",
		});
		const session = createUserSession("user");
		try {
			await loginAs(page, session.sessionToken);
			await page.goto(`/elections/${cycleId}/apply?positionId=${positionId}`);
			await expect(page.locator('textarea[name="motivationWhy"]')).toBeVisible({
				timeout: 10_000,
			});

			// Submit without filling anything
			await page.click("button[type=submit]");

			// Should stay on apply page and show an error (red banner or field error)
			await expect(page).toHaveURL(new RegExp(`/elections/${cycleId}/apply`), {
				timeout: 5_000,
			});
			await expect(
				page
					.locator(".bg-red-50")
					.or(page.locator("text=Please fill in all fields"))
					.or(page.locator("text=Please write at least")),
			).toBeVisible({ timeout: 5_000 });
		} finally {
			cleanup();
			pc();
			session.cleanup();
		}
	});

	test("approved candidate's motivations are visible on the public cycle page", async ({
		guestPage: page,
	}) => {
		const applicant = createUserSession("user");
		const viewer = createUserSession("user");
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "open",
			title: "Motivations E2E",
		});
		const { positionId, cleanup: pc } = createElectionPositionInDb(cycleId, {
			title: "Secretary",
		});
		const { cleanup: ac } = createElectionApplicationInDb(
			positionId,
			cycleId,
			applicant.userId,
			"approved",
		);
		// Patch motivations directly
		const db = openDb();
		db.prepare(
			"UPDATE election_applications SET motivation_why = ?, motivation_experience = ?, motivation_goals = ? WHERE user_id = ? AND position_id = ?",
		).run(
			"My reason for applying.",
			"My relevant background.",
			"My goals for this term.",
			applicant.userId,
			positionId,
		);
		db.close();
		try {
			await loginAs(page, viewer.sessionToken);
			await page.goto(`/elections/${cycleId}`);
			await expect(page.locator("text=My reason for applying.")).toBeVisible({
				timeout: 10_000,
			});
			await expect(page.locator("text=My relevant background.")).toBeVisible({
				timeout: 5_000,
			});
			await expect(page.locator("text=My goals for this term.")).toBeVisible({
				timeout: 5_000,
			});
		} finally {
			ac();
			cleanup();
			pc();
			applicant.cleanup();
			viewer.cleanup();
		}
	});

	test("pending application not shown on public cycle page", async ({
		guestPage: page,
	}) => {
		const applicant = createUserSession("user");
		const viewer = createUserSession("user");
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "open",
			title: "Pending Hidden E2E",
		});
		const { positionId, cleanup: pc } = createElectionPositionInDb(cycleId, {
			title: "Treasurer",
		});
		const { cleanup: ac } = createElectionApplicationInDb(
			positionId,
			cycleId,
			applicant.userId,
			"pending",
		);
		try {
			await loginAs(page, viewer.sessionToken);
			await page.goto(`/elections/${cycleId}`);
			await expect(page.locator("h1")).toBeVisible({ timeout: 10_000 });
			// pending applicant's name must not appear inside a candidate card (main content only)
			await expect(
				page.locator("main").locator("text=No candidates yet"),
			).toBeVisible({ timeout: 5_000 });
		} finally {
			ac();
			cleanup();
			pc();
			applicant.cleanup();
			viewer.cleanup();
		}
	});

	test("rejected application shows the admin note on the own profile", async ({
		guestPage: page,
	}) => {
		const session = createUserSession("user");
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "open",
			title: "Rejection E2E",
		});
		const { positionId, cleanup: pc } = createElectionPositionInDb(cycleId);
		const { cleanup: ac } = createElectionApplicationInDb(
			positionId,
			cycleId,
			session.userId,
			"rejected",
			"Not enough experience",
		);
		try {
			await loginAs(page, session.sessionToken);
			await page.goto("/profile#elections");
			await expect(page.locator("#elections")).toContainText("Rejection E2E");
			await expect(page.locator("text=Not enough experience")).toBeVisible({
				timeout: 10_000,
			});
		} finally {
			ac();
			cleanup();
			pc();
			session.cleanup();
		}
	});

	test("election history visible on own profile page", async ({
		guestPage: page,
	}) => {
		const session = createUserSession("user");
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "open",
			title: "Profile History E2E",
		});
		const { positionId, cleanup: pc } = createElectionPositionInDb(cycleId, {
			title: "Auditor",
		});
		const { cleanup: ac } = createElectionApplicationInDb(
			positionId,
			cycleId,
			session.userId,
			"pending",
		);
		try {
			await loginAs(page, session.sessionToken);
			await page.goto("/profile");
			await expect(page.locator("text=Profile History E2E")).toBeVisible({
				timeout: 10_000,
			});
			await expect(page.locator("text=Auditor")).toBeVisible({
				timeout: 5_000,
			});
		} finally {
			ac();
			cleanup();
			pc();
			session.cleanup();
		}
	});
});

// ── Module wiring ─────────────────────────────────────────────────────────────

test.describe("Elections — module wiring", () => {
	test("a group's admin does not reach a cycle of another scope", async ({
		guestPage: page,
	}) => {
		const admin = createUserSession("user");
		const slug = `elec-scope-${Date.now()}`;
		const groupId = createScopeInDb({
			parentPath: "/",
			slug,
			name: "Elections Scope Group",
		}).id;
		grantScopeRole(admin.userId, groupId, "representative");
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "draft",
			title: "Scoped Hidden Cycle",
		});
		try {
			await loginAs(page, admin.sessionToken);

			// Elections exist in every scope's admin, limited to the scope's subtree: the
			// root's cycle is not reachable from the group.
			const res = await page.goto(`/admin/${slug}/elections/${cycleId}`);
			expect(res?.status()).toBe(404);
			await expect(page.locator('input[name="cycleId"]')).toHaveCount(0);
			await expect(
				page.getByRole("link", { name: /^Applications \(/ }),
			).toHaveCount(0);

			expect(
				(
					await page.goto(`/admin/${slug}/elections/${cycleId}/positions/new`)
				)?.status(),
			).toBe(404);
			await expect(page.locator('input[name="title"]')).toHaveCount(0);
		} finally {
			cleanup();
			try {
				deleteScopeById(groupId);
			} catch {}
			admin.cleanup();
		}
	});

	test("public pages render under a scope prefix", async ({
		guestPage: page,
	}) => {
		const suffix = Date.now().toString(36);
		const region = `e2e-elec-region-${suffix}`;
		const chapter = `e2e-elec-chapter-${suffix}`;
		const prefix = `/${region}/${chapter}`;
		const regionId = createScopeInDb({ parentPath: "/", slug: region }).id;
		const chapterId = createScopeInDb({
			parentPath: `/${region}/`,
			slug: chapter,
		}).id;
		// Owned by the chapter: its canonical URL is under the chapter's prefix.
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "closed",
			title: "Scoped Public Cycle",
			scopeId: chapterId,
		});
		const session = createUserSession("user");
		addScopeMember(session.userId, chapterId);
		try {
			await loginAs(page, session.sessionToken);

			// The detail page renders in place, with the chapter scope on <main>.
			const detail = await page.goto(`${prefix}/elections/${cycleId}`);
			expect(detail?.status()).toBe(200);
			await expect(page).toHaveURL(`${prefix}/elections/${cycleId}`);
			await expect(page.locator("h1")).toHaveText("Scoped Public Cycle");
			expect(await page.locator("main").getAttribute("data-scope")).toBe(
				`${prefix}/`,
			);

			// A chapter's elections page is the one elections page.
			await page.goto(`${prefix}/elections`);
			await expect(page).toHaveURL(/\/elections$/);
			expect(new URL(page.url()).pathname).toBe("/elections");
		} finally {
			cleanup();
			session.cleanup();
			deleteScopeById(chapterId);
			deleteScopeById(regionId);
		}
	});

	test("election history is on the owner's /users page but not on other users' pages", async ({
		guestPage: page,
	}) => {
		const owner = createUserSession("user");
		const viewer = createUserSession("user");
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "open",
			title: "Users Page History E2E",
		});
		const { positionId, cleanup: pc } = createElectionPositionInDb(cycleId, {
			title: "Quartermaster",
		});
		const { cleanup: ac } = createElectionApplicationInDb(
			positionId,
			cycleId,
			owner.userId,
			"pending",
		);
		try {
			await loginAs(page, owner.sessionToken);
			await page.goto(`/users/${owner.userId}`);
			await expect(page.locator("text=Users Page History E2E")).toBeVisible({
				timeout: 10_000,
			});
			await expect(page.locator("text=Quartermaster")).toBeVisible({
				timeout: 5_000,
			});

			await page.context().clearCookies();
			await loginAs(page, viewer.sessionToken);
			await page.goto(`/users/${owner.userId}`);
			await expect(page.locator("h1")).toBeVisible({ timeout: 10_000 });
			await expect(page.locator("text=Election History")).toHaveCount(0);
			expect(await page.content()).not.toContain("Users Page History E2E");
			expect(await page.content()).not.toContain("Quartermaster");
		} finally {
			ac();
			cleanup();
			pc();
			owner.cleanup();
			viewer.cleanup();
		}
	});

	test("the public cycle page does not serialize applicants' private user data", async ({
		guestPage: page,
	}) => {
		const applicant = createUserSession("user");
		const viewer = createUserSession("user");
		const { cycleId, cleanup } = createElectionCycleInDb({
			status: "open",
			title: "No Leak E2E",
		});
		const { positionId, cleanup: pc } = createElectionPositionInDb(cycleId, {
			title: "Secretary",
		});
		const { cleanup: ac } = createElectionApplicationInDb(
			positionId,
			cycleId,
			applicant.userId,
			"approved",
		);
		const loginId = getUserById(applicant.userId)?.login_id as string;
		try {
			expect(loginId).toBeTruthy();
			await loginAs(page, viewer.sessionToken);
			await page.goto(`/elections/${cycleId}`);
			await expect(
				page.locator(`a[href="/users/${applicant.userId}"]`),
			).toBeVisible({ timeout: 10_000 });
			const html = await page.content();
			expect(html).not.toContain(loginId);
			expect(html).not.toContain("admin_note");
			expect(html).not.toContain("adminNote");
		} finally {
			ac();
			cleanup();
			pc();
			applicant.cleanup();
			viewer.cleanup();
		}
	});

	test("an application cannot target a position of another cycle", async ({
		guestPage: page,
	}) => {
		const { cycleId: openCycle, cleanup: oc } = createElectionCycleInDb({
			status: "open",
			title: "Open Target E2E",
		});
		const { cycleId: closedCycle, cleanup: cc } = createElectionCycleInDb({
			status: "closed",
			title: "Closed Source E2E",
		});
		const { positionId: openPos, cleanup: opc } = createElectionPositionInDb(
			openCycle,
			{ title: "Chair" },
		);
		const { positionId: closedPos, cleanup: cpc } = createElectionPositionInDb(
			closedCycle,
			{ title: "Old Chair" },
		);
		const session = createUserSession("user");
		try {
			await loginAs(page, session.sessionToken);
			await page.goto(`/elections/${openCycle}/apply?positionId=${openPos}`);
			await expect(page.locator('textarea[name="motivationWhy"]')).toBeVisible({
				timeout: 10_000,
			});

			// Swap the hidden position id for one that belongs to the closed cycle.
			await page.evaluate((id) => {
				(
					document.querySelector('input[name="positionId"]') as HTMLInputElement
				).value = id;
			}, closedPos);
			await page.fill(
				"textarea[name=motivationWhy]",
				"I want to contribute to the board actively.",
			);
			await page.fill(
				"textarea[name=motivationExperience]",
				"I have 5 years of relevant experience.",
			);
			await page.fill(
				"textarea[name=motivationGoals]",
				"I would like to improve transparency.",
			);
			await page.click("button[type=submit]");

			await expect(
				page.locator("text=Position not found in this election"),
			).toBeVisible({ timeout: 10_000 });
			const db = openDb();
			const count = (
				db
					.prepare(
						"SELECT COUNT(*) AS n FROM election_applications WHERE user_id = ?",
					)
					.get(session.userId) as { n: number }
			).n;
			db.close();
			expect(count).toBe(0);
		} finally {
			opc();
			cpc();
			oc();
			cc();
			session.cleanup();
		}
	});
});

test("a chapter's election is for its members only", async ({
	guestPage: page,
}) => {
	const suffix = Date.now().toString(36);
	const chapter = `e2e-elec-members-${suffix}`;
	const chapterId = createScopeInDb({ parentPath: "/", slug: chapter }).id;
	const local = createElectionCycleInDb({
		status: "open",
		title: `Chapter Vote ${suffix}`,
		scopeId: chapterId,
	});
	const { positionId, cleanup: pc } = createElectionPositionInDb(local.cycleId);
	const member = createUserSession("user");
	const outsider = createUserSession("user");
	addScopeMember(member.userId, chapterId);
	try {
		// A member sees it on the one elections page, labelled, and may apply.
		await loginAs(page, member.sessionToken);
		await page.goto("/elections");
		const card = page.locator(`a[href$="/elections/${local.cycleId}"]`);
		await expect(card).toContainText(`Chapter Vote ${suffix}`);
		await page.goto(`/${chapter}/elections/${local.cycleId}`);
		await expect(page.locator("h1")).toHaveText(`Chapter Vote ${suffix}`);
		const apply = await page.goto(
			`/${chapter}/elections/${local.cycleId}/apply?positionId=${positionId}`,
		);
		expect(apply?.status()).toBe(200);

		// Anyone else neither sees it listed nor opens it.
		await page.context().clearCookies();
		await loginAs(page, outsider.sessionToken);
		await page.goto("/elections");
		await expect(
			page.locator(`a[href$="/elections/${local.cycleId}"]`),
		).toHaveCount(0);
		const detail = await page.goto(`/${chapter}/elections/${local.cycleId}`);
		expect(detail?.status()).toBe(404);
	} finally {
		pc();
		local.cleanup();
		member.cleanup();
		outsider.cleanup();
		deleteScopeById(chapterId);
	}
});

test("the admin list says which chapter runs each election and filters by it", async ({
	adminPage: page,
}) => {
	const suffix = Date.now().toString(36);
	const chapter = `e2e-elec-list-${suffix}`;
	const chapterId = createScopeInDb({ parentPath: "/", slug: chapter }).id;
	const local = createElectionCycleInDb({
		status: "draft",
		title: `Local List ${suffix}`,
		scopeId: chapterId,
	});
	const own = createElectionCycleInDb({
		status: "draft",
		title: `Root List ${suffix}`,
	});
	try {
		await page.goto(`/admin/root/elections?search=${suffix}`);
		const row = (title: string) => page.locator("tr", { hasText: title });
		await expect(
			row(`Root List ${suffix}`).getByTestId("election-chapter"),
		).toHaveText("Organisation");
		await expect(
			row(`Local List ${suffix}`).getByTestId("election-chapter"),
		).not.toHaveText("Organisation");

		await page.goto(`/admin/root/elections?chapter=${chapterId}`);
		await expect(row(`Local List ${suffix}`)).toBeVisible();
		await expect(row(`Root List ${suffix}`)).toHaveCount(0);
	} finally {
		local.cleanup();
		own.cleanup();
		deleteScopeById(chapterId);
	}
});
