import { asc, eq, like, or } from "drizzle-orm";
import { db, sqlite } from "~/core/db/connection";
import { t } from "~/core/i18n";
import { isRefHref } from "~/core/refs/refs";
import { LinkError } from "~/core/refs/resolve";
import { refFromPath, resolveRef, toStoredLink } from "~/core/registry/refs";
import {
	invalidateManualRedirects,
	manualRedirectsGeneration,
} from "~/core/router/manual-redirects-cache";
import { CORE_ROUTE_SEGMENTS } from "~/core/router/reserved-slugs";
import { manualRedirects } from "~/core/router/schema";

/** Thrown for an old address or a target that cannot be saved. */
export class ManualRedirectError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "ManualRedirectError";
	}
}

/** Core routes a hand-entered redirect may not take over (the catch-all's ones may). */
const PROTECTED_SEGMENTS = new Set(
	CORE_ROUTE_SEGMENTS.filter(
		(segment) => !["notes", "articles", "search"].includes(segment),
	),
);

function safeDecode(value: string): string {
	try {
		return decodeURI(value);
	} catch {
		return value;
	}
}

/**
 * The key an old address is stored and matched under: decoded path with a leading and no
 * trailing slash, plus the query string when there is one (`/blog/?p=12` → `/blog?p=12`).
 * Accepts a full URL of the old site (`https://old.example.org/blog/x.html`); the host is
 * dropped. Null when there is no path. Pure.
 */
export function normalizeOldAddress(input: string): string | null {
	let value = input.trim();
	if (!value) return null;
	const absolute = /^https?:\/\/[^/?#]+/i.exec(value);
	if (absolute) value = value.slice(absolute[0].length) || "/";
	value = value.split("#")[0];
	if (!value.startsWith("/")) return null;
	const queryAt = value.indexOf("?");
	const rawPath = queryAt < 0 ? value : value.slice(0, queryAt);
	const query = queryAt < 0 ? "" : value.slice(queryAt + 1);
	const path = `/${safeDecode(rawPath).replace(/^\/+|\/+$/g, "")}`;
	return query ? `${path}?${safeDecode(query)}` : path;
}

/** The keys a request is looked up under, most specific first. Pure. */
export function requestKeys(pathname: string, search: string): string[] {
	const path = normalizeOldAddress(pathname) ?? "/";
	const query = search.replace(/^\?/, "");
	return query ? [`${path}?${safeDecode(query)}`, path] : [path];
}

/**
 * Parse an import: one redirect per line, `old,new` (a comma, semicolon or tab between them;
 * a header line and blank lines are skipped). Pure.
 */
export function parseRedirectImport(
	text: string,
): { line: number; from: string; to: string }[] {
	const rows: { line: number; from: string; to: string }[] = [];
	text.split(/\r?\n/).forEach((raw, index) => {
		const line = raw.trim();
		if (!line) return;
		const [from = "", to = ""] = line
			.split(/[,;\t]/)
			.map((cell) => cell.trim().replace(/^"(.*)"$/, "$1"));
		if (index === 0 && !from.startsWith("/") && !/^https?:/i.test(from)) return; // header
		rows.push({ line: index + 1, from, to });
	});
	return rows;
}

let cached: Map<string, string> | null = null;
let cachedVersion = "";

async function allManual(): Promise<Map<string, string>> {
	// data_version changes when another connection commits (seed scripts, test fixtures); this
	// process's own writes bump the generation.
	const version = `${sqlite.pragma("data_version", { simple: true })}:${manualRedirectsGeneration()}`;
	if (!cached || version !== cachedVersion) {
		const rows = await db.select().from(manualRedirects);
		cached = new Map(rows.map((r) => [r.fromPath, r.target]));
		cachedVersion = version;
	}
	return cached;
}

/** Check one pair and return what is stored; throws `ManualRedirectError`. */
async function prepare(
	fromInput: string,
	toInput: string,
): Promise<{ fromPath: string; target: string }> {
	const fromPath = normalizeOldAddress(fromInput);
	if (!fromPath || fromPath === "/")
		throw new ManualRedirectError(
			t("admin.redirects.invalidFrom", { value: fromInput }),
		);
	const pathOnly = fromPath.split("?")[0];
	const first = pathOnly.split("/").filter(Boolean)[0] ?? "";
	if (PROTECTED_SEGMENTS.has(first) || (await refFromPath(pathOnly)) !== null)
		throw new ManualRedirectError(
			t("admin.redirects.fromInUse", { value: fromInput }),
		);
	let target: string;
	try {
		target = await toStoredLink(toInput);
	} catch (error) {
		if (error instanceof LinkError)
			throw new ManualRedirectError(error.message);
		throw error;
	}
	if (!target || target === fromPath)
		throw new ManualRedirectError(
			t("admin.redirects.invalidTarget", { value: toInput }),
		);
	return { fromPath, target };
}

export const manualRedirectsService = {
	/** Where a request for an old address goes, or null (no redirect, or its target is gone). */
	async resolve(pathname: string, search: string): Promise<string | null> {
		const rows = await allManual();
		if (rows.size === 0) return null;
		for (const key of requestKeys(pathname, search)) {
			const target = rows.get(key);
			if (target === undefined) continue;
			return isRefHref(target) ? resolveRef(target) : target;
		}
		return null;
	},

	/** Every redirect, oldest address first; `search` filters by old address or target. */
	async list(search?: string) {
		const query = db.select().from(manualRedirects);
		const term = search?.trim();
		const rows = await (term
			? query.where(
					or(
						like(manualRedirects.fromPath, `%${term}%`),
						like(manualRedirects.target, `%${term}%`),
					),
				)
			: query
		).orderBy(asc(manualRedirects.fromPath));
		return Promise.all(
			rows.map(async (row) => ({
				...row,
				// What the target is now (a reference shows its current address).
				targetUrl: isRefHref(row.target)
					? await resolveRef(row.target)
					: row.target,
			})),
		);
	},

	/** Add or replace the redirect of one old address. */
	async save(fromInput: string, toInput: string): Promise<void> {
		const row = await prepare(fromInput, toInput);
		await db
			.insert(manualRedirects)
			.values(row)
			.onConflictDoUpdate({
				target: manualRedirects.fromPath,
				set: { target: row.target },
			});
		invalidateManualRedirects();
	},

	/**
	 * Import many at once (`parseRedirectImport`). All or nothing: when any line is wrong,
	 * nothing is saved and the problems are returned by line.
	 */
	async importText(
		text: string,
	): Promise<
		| { imported: number; problems: [] }
		| { imported: 0; problems: { line: number; message: string }[] }
	> {
		const problems: { line: number; message: string }[] = [];
		const rows: { fromPath: string; target: string }[] = [];
		for (const { line, from, to } of parseRedirectImport(text)) {
			try {
				rows.push(await prepare(from, to));
			} catch (error) {
				if (!(error instanceof ManualRedirectError)) throw error;
				problems.push({ line, message: error.message });
			}
		}
		if (problems.length > 0) return { imported: 0, problems };
		db.transaction((tx) => {
			for (const row of rows) {
				tx.insert(manualRedirects)
					.values(row)
					.onConflictDoUpdate({
						target: manualRedirects.fromPath,
						set: { target: row.target },
					})
					.run();
			}
		});
		invalidateManualRedirects();
		return { imported: rows.length, problems: [] };
	},

	async remove(fromPath: string): Promise<void> {
		await db
			.delete(manualRedirects)
			.where(eq(manualRedirects.fromPath, fromPath));
		invalidateManualRedirects();
	},
};
