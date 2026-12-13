import path from "node:path";
import { qwikVite } from "@qwik.dev/core/optimizer";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [qwikVite()],
	resolve: {
		alias: {
			// "~theme" must precede "~" so it isn't shadowed by the shorter prefix.
			"~theme": path.resolve(__dirname, "theme"),
			"~": path.resolve(__dirname, "src"),
		},
	},
	test: {
		environment: "node",
		globals: true,
		globalSetup: "./tests/vitest-global-setup.ts",
		// Every test file gets its own copy of the migrated database.
		setupFiles: ["./tests/vitest-db-per-file.ts"],
		include: ["src/**/*.spec.{ts,tsx}", "tests/unit/**/*.spec.{ts,tsx}"],
		exclude: ["tests/e2e/**", "tests/*.spec.ts"],
	},
});
