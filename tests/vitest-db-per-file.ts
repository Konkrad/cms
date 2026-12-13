/**
 * Vitest setup file, run before every test file: gives the file its own copy of the migrated
 * test database (made once by vitest-global-setup.ts), so test files running in parallel
 * never wait on each other's writes ("database is locked") or see each other's rows.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll } from "vitest";

const template = process.env.CMS_TEST_DB_TEMPLATE;
if (!template)
	throw new Error("CMS_TEST_DB_TEMPLATE is not set (global setup)");

const file = path.join(os.tmpdir(), `cms-test-${randomUUID()}.db`);
fs.copyFileSync(template, file);
process.env.DB_PATH = file;

afterAll(() => {
	for (const suffix of ["", "-wal", "-shm"])
		fs.rmSync(file + suffix, { force: true });
});
