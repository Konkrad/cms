/**
 * Vitest global setup — spins up testcontainers (mailpit, floci, stripe-mock)
 * and creates a migrated SQLite template database; vitest-db-per-file.ts copies it for
 * every test file.
 *
 * All ports and the template path are written into process.env so that the test
 * workers (and src/env.ts there) pick them up.
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import {
	GenericContainer,
	type StartedTestContainer,
	Wait,
} from "testcontainers";

let mailpit: StartedTestContainer;
let floci: StartedTestContainer;
let stripeMock: StartedTestContainer;
let tmpDbPath: string;

export async function setup() {
	// ── 1. Isolated test database ─────────────────────────────────────────────
	tmpDbPath = path.join(os.tmpdir(), `cms-test-${Date.now()}.db`);
	process.env.DB_PATH = tmpDbPath;
	// Apply the committed migrations to the blank temp DB, like the app does on start (they
	// also hold what the Drizzle schema cannot express, e.g. the search's FTS5 table).
	execSync("npx drizzle-kit migrate", {
		env: { ...process.env, DB_PATH: tmpDbPath },
		stdio: "pipe",
	});
	// One self-contained file to copy: everything written back, no WAL beside it.
	const template = new Database(tmpDbPath);
	template.pragma("journal_mode = DELETE");
	template.close();
	process.env.CMS_TEST_DB_TEMPLATE = tmpDbPath;

	// ── 2. Required env vars (non-container) ──────────────────────────────────
	process.env.NODE_ENV = "test";
	process.env.APP_URL ??= "http://localhost:5173";
	process.env.APP_NAME ??= "Test App";
	process.env.MAGIC_LINK_SECRET ??= "vitest-test-secret-not-for-production";
	process.env.TELEGRAM_BOT_TOKEN ??= "0:dummy";
	process.env.TELEGRAM_CHANNEL_ID ??= "0";

	// ── 3. Containers ─────────────────────────────────────────────────────────
	[mailpit, floci, stripeMock] = await Promise.all([
		// mailpit: SMTP (1025) + HTTP API (8025)
		new GenericContainer("axllent/mailpit")
			.withExposedPorts(1025, 8025)
			.withEnvironment({
				MP_SMTP_AUTH_ACCEPT_ANY: "1",
				MP_SMTP_AUTH_ALLOW_INSECURE: "1",
			})
			.withWaitStrategy(Wait.forListeningPorts())
			.start(),

		// floci: S3-compatible storage (local AWS emulator; any non-empty credentials)
		new GenericContainer("floci/floci:2.5.0")
			.withExposedPorts(4566)
			.withWaitStrategy(Wait.forListeningPorts())
			.start(),

		// stripe-mock: Stripe API responses
		new GenericContainer("stripe/stripe-mock")
			.withExposedPorts(12111)
			.withCommand(["stripe-mock", "--port", "12111"])
			.withWaitStrategy(Wait.forListeningPorts())
			.start(),
	]);

	// ── 4. Inject container addresses ─────────────────────────────────────────
	const smtpPort = mailpit.getMappedPort(1025);
	const mailpitApiPort = mailpit.getMappedPort(8025);
	const flociPort = floci.getMappedPort(4566);
	const stripePort = stripeMock.getMappedPort(12111);

	process.env.SMTP_HOST = "localhost";
	process.env.SMTP_PORT = String(smtpPort);
	process.env.SMTP_FROM = "test@example.com";
	process.env.MAILPIT_API_URL = `http://localhost:${mailpitApiPort}`;

	process.env.AWS_ENDPOINT = `http://localhost:${flociPort}`;
	process.env.AWS_ACCESS_KEY_ID = "test";
	process.env.AWS_SECRET_ACCESS_KEY = "testtest";
	process.env.AWS_REGION = "us-east-1";
	process.env.S3_BUCKET = "test-bucket";

	process.env.STRIPE_API_BASE_URL = `http://localhost:${stripePort}`;
	process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
	process.env.STRIPE_WEBHOOK_SECRET = "whsec_dummy";
}

export async function teardown() {
	await Promise.allSettled([
		mailpit?.stop(),
		floci?.stop(),
		stripeMock?.stop(),
	]);

	if (tmpDbPath && fs.existsSync(tmpDbPath)) {
		fs.unlinkSync(tmpDbPath);
	}
}
