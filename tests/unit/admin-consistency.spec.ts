import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// One look across the admin (`.claude/skills/admin-ui/SKILL.md`): buttons are `Button` (or a
// `ConfirmButton` with a `variant`) in the one size the admin layout sets, fields are `Input` /
// `Select` / `TextArea`, errors are an `Alert`, and no page has a "Back to …" button (the
// breadcrumbs lead back). New things are created on a page of their own (`…/new`) or in a
// dialog (`FormDialog`, `PersonPicker`), never in a form inline on a page ("Page or dialog").
// This test fails on hand-made versions of these in admin code.
const root = join(__dirname, "..", "..");
const ADMIN_DIRS = [
	"src/routes/admin",
	"src/core/admin",
	"src/modules/deals/admin",
	"src/modules/elections/admin",
	"src/modules/events/admin",
	"src/modules/jobs/admin",
	"src/modules/qualifications/admin",
];

/** Files allowed to break a rule, with the reason. Never add one to silence a failure. */
const ALLOWED: Record<string, string[]> = {
	// The shared parts themselves build their fields from plain elements.
	"src/core/admin/Frame/Frame.tsx": ["raw-field"],
	"src/core/admin/SearchBar/SearchBar.tsx": ["raw-field"],
	// Full-screen workspaces have a slim bar with a back link instead of breadcrumbs.
	"src/routes/admin/[scope]/pages/[id]/builder/index.tsx": ["back-button"],
	"src/routes/admin/[scope]/newsletter/[id]/index.tsx": ["back-button"],
	"src/modules/events/admin/scan.tsx": ["back-button"],
};

type Rule = {
	pattern: RegExp;
	fix: string;
	/** Further condition on the file (path and source) for the pattern to count. */
	when?: (file: string, source: string) => boolean;
};

const RULES: Record<string, Rule> = {
	"button-size": {
		pattern: /<Button\b[^>]*\bsize=/s,
		fix: "leave out `size`: the admin layout sets one button size",
	},
	"hand-button": {
		pattern:
			/<(button|a|Link)\b[^>]*?class="[^"]*\b(bg-(blue|gray|red|green|emerald)-\d+|border-gray-300)\b[^"]*\bpx-\d[^"]*"/s,
		fix: "use `Button` (with `href` for a link), or `ConfirmButton variant=…`",
	},
	"error-box": {
		pattern: /bg-red-50/,
		fix: 'use `<Alert variant="error">`',
	},
	"raw-field": {
		pattern:
			/<(input|select|textarea)\b(?![^>]*type="(hidden|checkbox|radio|file|search)")/s,
		fix: "use `Input`, `Select` or `TextArea` (with `label` or `aria-label`)",
	},
	"back-button": {
		pattern: /[Bb]ackTo\w*"\)/,
		fix: "remove the back button: the breadcrumbs lead back",
	},
	"inline-create": {
		// A create/add form on a page, or a form shown and hidden by a toggle.
		pattern: /<Form\b[^>]*?action=\{(create|add)\w*\}|\bshow\w*Form\b/is,
		when: (file, source) =>
			!/(^|\/)new(\.tsx$|\/)/.test(file) && !/<PersonPicker\b/.test(source),
		fix: "create on a page of its own (…/new) when it has written content and an edit page, else in a `FormDialog`",
	},
};

const breaks = (rule: Rule, file: string) => {
	const source = readFileSync(join(root, file), "utf8");
	return rule.pattern.test(source) && (rule.when?.(file, source) ?? true);
};

function tsxFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return tsxFiles(path);
		return name.endsWith(".tsx") ? [path] : [];
	});
}

describe("admin consistency", () => {
	const files = ADMIN_DIRS.flatMap((dir) => tsxFiles(join(root, dir)));

	for (const [rule, definition] of Object.entries(RULES)) {
		it(`no ${rule} (${definition.fix})`, () => {
			const offenders = files
				.map((file) => relative(root, file))
				.filter((file) => !ALLOWED[file]?.includes(rule))
				.filter((file) => breaks(definition, file));
			expect(offenders).toEqual([]);
		});
	}

	it("lists only files that still need their exception", () => {
		const stale = Object.entries(ALLOWED).flatMap(([file, rules]) =>
			rules
				.filter((rule) => !breaks(RULES[rule], file))
				.map((rule) => `${file}: ${rule}`),
		);
		expect(stale).toEqual([]);
	});
});
