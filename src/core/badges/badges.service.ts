import crypto from "crypto";
import { and, eq } from "drizzle-orm";
import {
	type BadgeDefinition,
	badgeDefinitions,
	insertBadgeDefinitionSchema,
	updateBadgeDefinitionSchema,
} from "~/core/badges/schema/badge-definitions";
import {
	type BadgeSource,
	insertUserBadgeSchema,
	type UserBadge,
	userBadges,
} from "~/core/badges/schema/user-badges";
import { db } from "~/core/db/connection";

/**
 * Badges: labels on a person's public profile. Admins define the manual ones and give them by
 * hand; an approved qualification and the events module's rules give theirs automatically.
 */
export const badgesService = {
	async getByUser(userId: string): Promise<UserBadge[]> {
		return db.query.userBadges.findMany({
			where: { userId },
			orderBy: { grantedAt: "desc" },
		});
	},

	async getAll(): Promise<UserBadge[]> {
		return db.query.userBadges.findMany({ orderBy: { grantedAt: "desc" } });
	},

	/** Gives a badge once; a person who already has the slug keeps the existing one. */
	async grant(
		userId: string,
		slug: string,
		label: string,
		source: BadgeSource,
		sourceId?: string,
		grantedBy?: string,
	): Promise<UserBadge> {
		const [existing] = await db
			.select()
			.from(userBadges)
			.where(and(eq(userBadges.userId, userId), eq(userBadges.slug, slug)))
			.limit(1);
		if (existing) return existing;

		const validated = insertUserBadgeSchema.parse({
			id: crypto.randomUUID(),
			userId,
			slug,
			label,
			source,
			sourceId: sourceId ?? null,
			grantedBy: grantedBy ?? null,
		});
		const [row] = await db
			.insert(userBadges)
			.values(validated as any)
			.returning();
		return row;
	},

	async adminGrant(
		userId: string,
		slug: string,
		label: string,
		adminUserId: string,
	): Promise<UserBadge> {
		return this.grant(userId, slug, label, "manual", undefined, adminUserId);
	},

	/** Takes a manual badge away. Badges from a qualification or a rule follow their source. */
	async revoke(userId: string, slug: string): Promise<void> {
		await db
			.delete(userBadges)
			.where(
				and(
					eq(userBadges.userId, userId),
					eq(userBadges.slug, slug),
					eq(userBadges.source, "manual"),
				),
			);
	},

	// ── Badge definitions (the manual badges admins can give) ───────────────────

	async getDefinitions(): Promise<BadgeDefinition[]> {
		return db.query.badgeDefinitions.findMany({
			orderBy: { label: "asc" },
		});
	},

	async createDefinition(data: {
		slug: string;
		label: string;
		description?: string;
	}): Promise<BadgeDefinition> {
		const validated = insertBadgeDefinitionSchema.parse({
			id: crypto.randomUUID(),
			...data,
		});
		const [row] = await db
			.insert(badgeDefinitions)
			.values(validated as any)
			.returning();
		return row;
	},

	async updateDefinition(
		id: string,
		data: Partial<{
			slug: string;
			label: string;
			description: string | null;
		}>,
	): Promise<BadgeDefinition> {
		const validated = updateBadgeDefinitionSchema.parse(data);
		const [row] = await db
			.update(badgeDefinitions)
			.set({ ...validated, updatedAt: new Date().toISOString() } as any)
			.where(eq(badgeDefinitions.id, id))
			.returning();
		return row;
	},

	async deleteDefinition(id: string): Promise<void> {
		await db.delete(badgeDefinitions).where(eq(badgeDefinitions.id, id));
	},

	async grantFromDefinition(
		userId: string,
		definitionId: string,
		adminUserId: string,
	): Promise<UserBadge | null> {
		const def = await db.query.badgeDefinitions.findFirst({
			where: { id: definitionId },
		});
		if (!def) return null;
		return this.grant(
			userId,
			def.slug,
			def.label,
			"manual",
			definitionId,
			adminUserId,
		);
	},
};
