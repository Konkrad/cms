import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "~/core/db/connection";
import { formQuestions, validateAnswers } from "~/core/forms/answers";
import { formValidationService } from "~/core/forms/form-validation.service";
import { buildFormPath } from "~/core/forms/forms";
import { markProblems, withoutMarks } from "~/core/forms/profile-marks";
import { profileValuesService } from "~/core/forms/profile-values.service";
import { formResults } from "~/core/forms/schema/form-results";
import { type Form, type FormSchema, forms } from "~/core/forms/schema/forms";
import { t } from "~/core/i18n";
import { scopesService } from "~/core/scopes/scopes.service";
import { slugify, uniqueSlug } from "~/core/shared/slug";

export type { Form, FormSchema };

/** The form has results, so its questions can no longer change (spec 4.10). */
export class FormLockedError extends Error {
	constructor() {
		super(t("core.forms.locked"));
		this.name = "FormLockedError";
	}
}

/** Bad input from an admin (unknown purpose, a form outside the scope, …). */
export class FormInputError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "FormInputError";
	}
}

export interface FormInput {
	scopeId: string;
	title: string;
	slug: string;
	description?: string | null;
	schema: FormSchema;
	purpose?: string | null;
	visibility?: "private" | "public";
	allowResubmission?: boolean;
	createdBy: string | null;
}

/** Fields an admin may change; `schema` only while the form has no results. */
export type FormUpdate = Partial<
	Pick<
		FormInput,
		| "title"
		| "slug"
		| "description"
		| "schema"
		| "visibility"
		| "allowResubmission"
	>
>;

const sameJson = (a: unknown, b: unknown) =>
	JSON.stringify(a) === JSON.stringify(b);

/** Bad marks (#147) are refused like any other invalid question. */
function assertMarks(schema: FormSchema): void {
	const [problem] = markProblems(schema);
	if (problem) throw new FormInputError(problem);
}

/** Ids of the scope and its ancestors, nearest first. */
async function scopeChain(scopeId: string): Promise<string[]> {
	const ancestors = await scopesService.getAncestors(scopeId);
	return [scopeId, ...ancestors.map((a) => a.id).reverse()];
}

export const formsService = {
	buildFormPath(form: Pick<Form, "id" | "slug">): string {
		return buildFormPath(form);
	},

	async getById(id: string): Promise<Form | undefined> {
		return db.query.forms.findFirst({ where: { id } });
	},

	async getByRouteSlug(routeSlug: string): Promise<Form | undefined> {
		const id = routeSlug.substring(0, 36);
		if (!id || id.length !== 36) return undefined;
		return this.getById(id);
	},

	/** Forms owned by one scope, newest first. */
	async listOwn(scopeId: string): Promise<Form[]> {
		return db.query.forms.findMany({
			where: { scopeId },
			orderBy: { createdAt: "desc" },
		});
	},

	/**
	 * Surveys a scope may use: its own and its ancestors', nearest scope first (what an event
	 * can pick as its own application form).
	 */
	async listAvailableSurveys(scopeId: string): Promise<Form[]> {
		const chain = await scopeChain(scopeId);
		const rows = await db
			.select()
			.from(forms)
			.where(and(inArray(forms.scopeId, chain), isNull(forms.purpose)))
			.orderBy(desc(forms.createdAt));
		return rows.sort(
			(a, b) => chain.indexOf(a.scopeId) - chain.indexOf(b.scopeId),
		);
	},

	/** Whether the form is available in the scope (owned by it or by an ancestor). */
	async isAvailableIn(form: Pick<Form, "scopeId">, scopeId: string) {
		return (await scopeChain(scopeId)).includes(form.scopeId);
	},

	async countResults(formId: string): Promise<number> {
		const [row] = await db
			.select({ total: count() })
			.from(formResults)
			.where(eq(formResults.formId, formId));
		return Number(row?.total ?? 0);
	},

	/** A form with at least one result is locked: its questions can no longer change. */
	async isLocked(formId: string): Promise<boolean> {
		return (await this.countResults(formId)) > 0;
	},

	async create(input: FormInput): Promise<Form> {
		const schema = formValidationService.validateSurveyJson(input.schema, {
			allowEmpty: Boolean(input.purpose),
		});
		assertMarks(schema);
		const now = new Date().toISOString();
		const [created] = await db
			.insert(forms)
			.values({
				id: crypto.randomUUID(),
				scopeId: input.scopeId,
				title: input.title,
				slug: input.slug,
				description: input.description ?? null,
				schema,
				purpose: input.purpose || null,
				visibility: input.visibility ?? "private",
				allowResubmission: input.allowResubmission ?? false,
				createdBy: input.createdBy,
				createdAt: now,
				updatedAt: now,
			})
			.returning();
		return created;
	},

	/**
	 * Updates the whitelisted fields. A changed schema on a form with results throws
	 * `FormLockedError` (an unchanged one is fine, so the edit page can resend it), unless only
	 * its profile marks changed (#147): the answers stay valid, and the profile values of its
	 * results are written again.
	 */
	async update(id: string, changes: FormUpdate): Promise<Form | undefined> {
		const current = await this.getById(id);
		if (!current) return undefined;
		const set: Partial<Form> = { updatedAt: new Date().toISOString() };
		if (changes.schema !== undefined) {
			const schema = formValidationService.validateSurveyJson(changes.schema, {
				allowEmpty: Boolean(current.purpose),
			});
			assertMarks(schema);
			if (!sameJson(schema, current.schema)) {
				const onlyMarks = sameJson(
					withoutMarks(schema),
					withoutMarks(current.schema),
				);
				if (!onlyMarks && (await this.isLocked(id)))
					throw new FormLockedError();
				set.schema = schema;
			}
		}
		if (changes.title !== undefined) set.title = changes.title;
		if (changes.slug !== undefined) set.slug = changes.slug;
		if (changes.description !== undefined)
			set.description = changes.description;
		if (changes.visibility !== undefined) set.visibility = changes.visibility;
		if (changes.allowResubmission !== undefined)
			set.allowResubmission = changes.allowResubmission;
		const [updated] = await db
			.update(forms)
			.set(set)
			.where(eq(forms.id, id))
			.returning();
		if (set.schema) await profileValuesService.rebuildForm(id);
		return updated;
	},

	/**
	 * An editable copy of a survey (same questions and settings) in `scopeId` (default: the
	 * original's scope): how admins change the questions of a locked survey. Workflow forms are
	 * never copied: each workflow keeps its one form.
	 */
	async duplicate(
		id: string,
		createdBy: string | null,
		scopeId?: string,
	): Promise<Form> {
		const original = await this.getById(id);
		if (!original) throw new FormInputError(t("core.forms.notFound"));
		if (original.purpose)
			throw new FormInputError(t("core.forms.noWorkflowCopies"));
		const targetScope = scopeId ?? original.scopeId;
		const slug = await uniqueSlug(
			slugify(`${original.slug}-copy`) || "form-copy",
			async (s) =>
				Boolean(
					await db.query.forms.findFirst({
						where: { scopeId: targetScope, slug: s },
						columns: { id: true },
					}),
				),
		);
		return this.create({
			scopeId: targetScope,
			title: `${original.title} (copy)`,
			slug,
			description: original.description,
			schema: original.schema,
			purpose: null,
			visibility: original.visibility,
			allowResubmission: original.allowResubmission,
			createdBy,
		});
	},

	/** Answers validated against the form's schema (throws `FormAnswerError`). */
	validateAnswers(form: Pick<Form, "schema">, raw: unknown) {
		return validateAnswers(form.schema, raw);
	},

	questions(form: Pick<Form, "schema">) {
		return formQuestions(form.schema);
	},
};

/**
 * Workflow forms (spec 4.10): one form per purpose for the whole organisation, owned by the root.
 * It exists from the start, empty; while it has no questions its workflow skips the step.
 */
export const workflowFormsService = {
	/** The organisation's form of a purpose, empty or not. */
	async get(purpose: string): Promise<Form | undefined> {
		const root = await scopesService.getRoot();
		if (!root) return undefined;
		return db.query.forms.findFirst({
			where: { scopeId: root.id, purpose },
			orderBy: { createdAt: "asc" },
		});
	},

	/** The form a workflow asks, or undefined while it has no questions (the step is skipped). */
	async active(purpose: string): Promise<Form | undefined> {
		const form = await this.get(purpose);
		return form && formQuestions(form.schema).length > 0 ? form : undefined;
	},

	/** Creates the empty form of every purpose that has none yet (titled after the purpose). */
	async ensureAll(
		purposes: ReadonlyArray<{ purpose: string; label: string }>,
		createdBy: string | null,
	): Promise<void> {
		const root = await scopesService.getRoot();
		if (!root) return;
		for (const { purpose, label } of purposes) {
			if (await this.get(purpose)) continue;
			await formsService.create({
				scopeId: root.id,
				title: label,
				// No public page: the slug is only a technical value (#147).
				slug: purpose.replace(/\./g, "-"),
				description: null,
				schema: { title: label, pages: [{ name: "page1", elements: [] }] },
				purpose,
				createdBy,
			});
		}
	},
};
