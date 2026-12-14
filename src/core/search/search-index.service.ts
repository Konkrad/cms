import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { toPlainText } from "~/core/content/content-items";
import { articles } from "~/core/content/schema/articles";
import { notes } from "~/core/content/schema/notes";
import { db } from "~/core/db/connection";
import { profileValues } from "~/core/forms/schema/profile-values";
import { activeMemberIds } from "~/core/memberships/memberships.service";
import { userMemberships } from "~/core/memberships/schema";
import { users } from "~/core/users/schema";
import {
	articleSearchIndex,
	noteSearchIndex,
	personSearchIndex,
} from "./schema";

/** What a profile shows in the word index: its name and the values marked for members. */
type PersonText = { name: string; profile: string };

/** The words of these people's profiles, for those with a membership tier (others: none). */
async function personTexts(
	userIds: readonly string[],
): Promise<Map<string, PersonText>> {
	const out = new Map<string, PersonText>();
	if (userIds.length === 0) return out;
	const people = await db
		.select({ id: users.id, name: users.name, familyName: users.familyName })
		.from(users)
		.where(
			and(
				inArray(users.id, [...userIds]),
				inArray(users.id, activeMemberIds()),
			),
		);
	if (people.length === 0) return out;
	const values = await db
		.select({ userId: profileValues.userId, label: profileValues.label })
		.from(profileValues)
		.where(
			and(
				inArray(
					profileValues.userId,
					people.map((p) => p.id),
				),
				eq(profileValues.current, true),
				eq(profileValues.visibility, "members"),
			),
		)
		.orderBy(asc(profileValues.answeredAt), asc(profileValues.position));
	const labels = new Map<string, string[]>();
	for (const v of values) {
		const list = labels.get(v.userId) ?? [];
		if (!list.includes(v.label)) list.push(v.label);
		labels.set(v.userId, list);
	}
	for (const p of people)
		out.set(p.id, {
			name: `${p.name} ${p.familyName}`.trim(),
			profile: (labels.get(p.id) ?? []).join(" · "),
		});
	return out;
}

const textOf = (p: PersonText) => `${p.name}\n${p.profile}`;

/**
 * Keeps the word indexes of articles, notes and profiles up to date (server-only). The
 * articles and notes services call `syncArticle` / `syncNote` when an item is saved and
 * `removeArticle` / `removeNote` when it is deleted; saved profile answers and profile edits
 * call `syncPeople`. The `search-index` schedule catches up whatever was written another way
 * (before search existed, imports, membership changes) and removes words of deleted items.
 */
export const searchIndexService = {
	/** Writes the article's title and plain text to the word index. */
	async syncArticle(id: string): Promise<void> {
		const article = await db.query.articles.findFirst({ where: { id } });
		if (!article) return this.removeArticle(id);
		db.transaction((tx) => {
			tx.run(sql`DELETE FROM articles_fts WHERE article_id = ${id}`);
			tx.run(
				sql`INSERT INTO articles_fts (article_id, title, body) VALUES (${id}, ${article.title}, ${toPlainText(article.body)})`,
			);
			tx.insert(articleSearchIndex)
				.values({ articleId: id, sourceUpdatedAt: article.updatedAt })
				.onConflictDoUpdate({
					target: articleSearchIndex.articleId,
					set: { sourceUpdatedAt: article.updatedAt },
				})
				.run();
		});
	},

	/** Removes a deleted article's words (its index row goes with the article). */
	async removeArticle(id: string): Promise<void> {
		db.run(sql`DELETE FROM articles_fts WHERE article_id = ${id}`);
	},

	/** Writes the note's plain text to the word index. */
	async syncNote(id: string): Promise<void> {
		const note = await db.query.notes.findFirst({ where: { id } });
		if (!note) return this.removeNote(id);
		db.transaction((tx) => {
			tx.run(sql`DELETE FROM notes_fts WHERE note_id = ${id}`);
			tx.run(
				sql`INSERT INTO notes_fts (note_id, body) VALUES (${id}, ${toPlainText(note.body)})`,
			);
			tx.insert(noteSearchIndex)
				.values({ noteId: id, sourceUpdatedAt: note.updatedAt })
				.onConflictDoUpdate({
					target: noteSearchIndex.noteId,
					set: { sourceUpdatedAt: note.updatedAt },
				})
				.run();
		});
	},

	/** Removes a deleted note's words (its index row goes with the note). */
	async removeNote(id: string): Promise<void> {
		db.run(sql`DELETE FROM notes_fts WHERE note_id = ${id}`);
	},

	/**
	 * Writes these people's profiles to the word index, or removes them when they have no
	 * membership tier (any more). Returns how many entries changed.
	 */
	async syncPeople(userIds: readonly string[]): Promise<number> {
		if (userIds.length === 0) return 0;
		const texts = await personTexts(userIds);
		const indexed = new Map(
			(
				await db
					.select()
					.from(personSearchIndex)
					.where(inArray(personSearchIndex.userId, [...userIds]))
			).map((r) => [r.userId, r.text]),
		);
		let changed = 0;
		for (const id of userIds) {
			const next = texts.get(id);
			const current = indexed.get(id);
			if (next ? current === textOf(next) : current === undefined) continue;
			changed++;
			db.transaction((tx) => {
				tx.run(sql`DELETE FROM people_fts WHERE user_id = ${id}`);
				if (!next) {
					tx.delete(personSearchIndex)
						.where(eq(personSearchIndex.userId, id))
						.run();
					return;
				}
				tx.run(
					sql`INSERT INTO people_fts (user_id, name, profile) VALUES (${id}, ${next.name}, ${next.profile})`,
				);
				tx.insert(personSearchIndex)
					.values({ userId: id, text: textOf(next) })
					.onConflictDoUpdate({
						target: personSearchIndex.userId,
						set: { text: textOf(next) },
					})
					.run();
			});
		}
		return changed;
	},

	/** One run of the `search-index` schedule; returns how many entries were (re)written. */
	async indexPending(): Promise<number> {
		const staleArticles = await db
			.select({ id: articles.id })
			.from(articles)
			.leftJoin(
				articleSearchIndex,
				eq(articleSearchIndex.articleId, articles.id),
			)
			.where(
				or(
					isNull(articleSearchIndex.articleId),
					ne(articleSearchIndex.sourceUpdatedAt, articles.updatedAt),
				),
			);
		for (const { id } of staleArticles) await this.syncArticle(id);
		db.run(
			sql`DELETE FROM articles_fts WHERE article_id NOT IN (SELECT id FROM articles)`,
		);

		const staleNotes = await db
			.select({ id: notes.id })
			.from(notes)
			.leftJoin(noteSearchIndex, eq(noteSearchIndex.noteId, notes.id))
			.where(
				or(
					isNull(noteSearchIndex.noteId),
					ne(noteSearchIndex.sourceUpdatedAt, notes.updatedAt),
				),
			);
		for (const { id } of staleNotes) await this.syncNote(id);
		db.run(
			sql`DELETE FROM notes_fts WHERE note_id NOT IN (SELECT id FROM notes)`,
		);

		// Profiles: everyone with a membership (also ended) or in the index, in batches.
		const candidates = (
			await db
				.select({ id: users.id })
				.from(users)
				.where(
					or(
						inArray(
							users.id,
							db.select({ id: userMemberships.userId }).from(userMemberships),
						),
						inArray(
							users.id,
							db
								.select({ id: personSearchIndex.userId })
								.from(personSearchIndex),
						),
					),
				)
		).map((r) => r.id);
		let people = 0;
		for (let i = 0; i < candidates.length; i += 200)
			people += await this.syncPeople(candidates.slice(i, i + 200));
		db.run(
			sql`DELETE FROM people_fts WHERE user_id NOT IN (SELECT user_id FROM person_search_index)`,
		);
		return staleArticles.length + staleNotes.length + people;
	},
};
