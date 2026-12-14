/**
 * The public part of the feature notes, for the marketing site (promo-site): every note with
 * `public: true` in its frontmatter gives its title, its "In short" section (Markdown, written
 * for visitors) and the name of its screen recording (`video:`, a spec in
 * scripts/promo-videos/). Nothing else of a note (rules, decisions, open points) leaves the
 * repository.
 *
 *   npx tsx scripts/promo-features.ts [out.json]   (default: stdout)
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";

export interface PublicFeature {
	/** The note's name, a stable id for the page. */
	id: string;
	title: string;
	/** The "In short" section, Markdown. */
	summary: string;
	/** The recording's name (`<name>.mp4` among the promo videos), if any. */
	video: string | null;
	/** Where the note lives, for maintainers. */
	source: string;
}

const root = join(import.meta.dirname, "..");

function featureNotes(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (!statSync(path).isDirectory()) return [];
		if (name === "features")
			return readdirSync(path)
				.filter((f) => f.endsWith(".md"))
				.map((f) => join(path, f));
		return featureNotes(path);
	});
}

/** A frontmatter value of a note (`key: value` on one line), or null. */
export function frontmatterValue(source: string, key: string): string | null {
	const frontmatter = source.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
	const value = frontmatter.match(new RegExp(`^${key}:\\s*(.+)$`, "m"))?.[1];
	return value?.replace(/\s+#.*$/, "").trim() || null;
}

/** The text of the "## In short" section, up to the next heading or diagram. */
export function inShort(source: string): string {
	const body = source.match(
		/^## In short\n([\s\S]*?)(?=^#{1,6} |^```|(?![\s\S]))/m,
	);
	return body?.[1].trim() ?? "";
}

/** The public notes of the repository, sorted by title. */
export function publicFeatures(): PublicFeature[] {
	return featureNotes(join(root, "src"))
		.map((path) => ({ path, source: readFileSync(path, "utf8") }))
		.filter(({ source }) => frontmatterValue(source, "public") === "true")
		.map(({ path, source }) => ({
			id: basename(path, ".md"),
			title: source.match(/^# (.+)$/m)?.[1].trim() ?? basename(path, ".md"),
			summary: inShort(source),
			video: frontmatterValue(source, "video"),
			source: relative(root, path),
		}))
		.sort((a, b) => a.title.localeCompare(b.title));
}

if (process.argv[1]?.endsWith("promo-features.ts")) {
	const json = `${JSON.stringify(publicFeatures(), null, "\t")}\n`;
	const out = process.argv[2];
	if (out) writeFileSync(out, json);
	else process.stdout.write(json);
}
