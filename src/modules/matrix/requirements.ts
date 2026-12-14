import { z } from "zod";
import { defineRequirement, moduleSettings, t } from "~/core";

/**
 * The person's Matrix ID (`@name:server`), asked on the settings page only (never blocks a page):
 * the bot invites it to the rooms of the person's chapters. Empty = no Matrix.
 */
export const MATRIX_SETTINGS_CONTEXT = "matrix.settings";
export const MATRIX_ACCOUNT = "matrix.account";

export const MATRIX_ID_PATTERN = /^@[a-z0-9._=\-/+]+:[a-z0-9.-]+(:\d+)?$/i;

export const matrixAccountRequirement = defineRequirement({
	id: MATRIX_ACCOUNT,
	version: 1,
	contexts: [MATRIX_SETTINGS_CONTEXT],
	title: t("matrix.account.title"),
	description: t("matrix.account.description"),
	// Only offered once a homeserver is configured.
	isApplicable: () => moduleSettings("matrix").homeserverUrl !== "",
	input: z.object({
		matrixId: z
			.string()
			.trim()
			.refine((v) => v === "" || MATRIX_ID_PATTERN.test(v), {
				message: t("matrix.account.invalid"),
			}),
	}),
	fields: [
		{
			name: "matrixId",
			label: t("matrix.account.matrixId"),
			type: "text",
			maxLength: 255,
		},
	],
});

export const matrixRequirements = [matrixAccountRequirement];

/** The stored Matrix ID of a requirement value, or null. */
export function matrixIdOf(value: unknown): string | null {
	if (!value || typeof value !== "object") return null;
	const id = (value as { matrixId?: unknown }).matrixId;
	return typeof id === "string" && MATRIX_ID_PATTERN.test(id) ? id : null;
}
