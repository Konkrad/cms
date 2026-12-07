import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Every admin page uses the one page frame (`.claude/skills/admin-ui/SKILL.md`): a
// `PageHeader` (title, intro, actions), then `AdminTabs` and a `FilterRow` where it needs them,
// never a header, tab row or back link of its own. A page is on the frame when its route file,
// a file it imports by relative path (a module's admin component) or a layout between it and
// the `[scope]` layout renders the header.
const root = join(__dirname, "..", "..");
const adminDir = join(root, "src/routes/admin/[scope]");

/** Pages not moved onto the frame yet (by route folder). Shrinks area by area; never add one. */
const NOT_YET = new Set<string>([
	".",
	"articles",
	"articles/[id]/edit",
	"articles/new",
	"badges",
	"deals",
	"deals/[id]/edit",
	"deals/new",
	"elections",
	"elections/[id]",
	"elections/[id]/positions/new",
	"elections/new",
	"forms/[id]/edit",
	"forms/[id]/responses",
	"forms/new",
	"jobs",
	"jobs/[id]/edit",
	"members",
	"notes",
	"notes/[id]/edit",
	"notifications",
	"pages",
	"pages/[id]/edit",
	"pages/new",
	"payments",
	"qualifications",
	"scope",
	"statistics",
	"users",
]);

/** Pages that keep their own full-screen layout, with the reason. */
const OWN_LAYOUT = new Set<string>([
	// The page builder: blocks, a preview in the site's design and settings (decided 2026-12).
	"pages/[id]/builder",
]);

function routeFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return routeFiles(path);
		return name === "index.tsx" ? [path] : [];
	});
}

/** The file and the files it imports by relative path, one level deep (module components). */
function withRelativeImports(file: string): string[] {
	const source = readFileSync(file, "utf8");
	const imports = [...source.matchAll(/from\s+"(\.{1,2}\/[^"]+)"/g)].flatMap(
		([, spec]) => {
			const base = resolve(dirname(file), spec);
			return [`${base}.tsx`, `${base}.ts`, join(base, "index.tsx")].filter(
				existsSync,
			);
		},
	);
	return [file, ...imports];
}

/** Layouts below the `[scope]` layout that wrap a page (e.g. one event's tabs). */
function ancestorLayouts(file: string): string[] {
	const layouts: string[] = [];
	for (let dir = dirname(file); dir !== adminDir; dir = dirname(dir)) {
		const layout = join(dir, "layout.tsx");
		if (existsSync(layout)) layouts.push(layout);
	}
	return layouts;
}

const usesFrame = (file: string) =>
	readFileSync(file, "utf8").includes("PageHeader");

const pages = routeFiles(adminDir)
	// Redirects and endpoints render nothing.
	.filter((file) =>
		/export default component\$/.test(readFileSync(file, "utf8")),
	)
	.map((file) => ({
		page: relative(adminDir, dirname(file)) || ".",
		files: withRelativeImports(file),
		onFrame: [
			...withRelativeImports(file),
			...ancestorLayouts(file).flatMap(withRelativeImports),
		].some(usesFrame),
	}));

describe("admin page frame", () => {
	it("is used by every admin page that is not listed as pending", () => {
		const off = pages
			.filter(
				(p) => !p.onFrame && !NOT_YET.has(p.page) && !OWN_LAYOUT.has(p.page),
			)
			.map((p) => p.page);
		expect(off).toEqual([]);
	});

	it("gives a page on the frame no title of its own", () => {
		const ownTitle = pages
			.filter((p) => p.onFrame)
			.flatMap((p) =>
				p.files
					.filter((f) => readFileSync(f, "utf8").includes("<h1"))
					.map((f) => `${p.page}: ${relative(root, f)}`),
			);
		expect(ownTitle).toEqual([]);
	});

	it("lists only pages that are still off the frame", () => {
		const done = pages
			.filter((p) => p.onFrame && NOT_YET.has(p.page))
			.map((p) => p.page);
		const gone = [...NOT_YET, ...OWN_LAYOUT].filter(
			(page) => !pages.some((p) => p.page === page),
		);
		expect([...done, ...gone]).toEqual([]);
	});
});
