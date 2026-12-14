import { and, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { logins } from "~/core/auth/schema/logins";
import { sessions } from "~/core/auth/schema/sessions";
import { badgesService } from "~/core/badges/badges.service";
import { db } from "~/core/db/connection";
import { formatCountry } from "~/core/i18n";
import { isMembershipActive } from "~/core/memberships/memberships.service";
import {
	type UserMembership,
	userMemberships,
} from "~/core/memberships/schema";
import { scopeRoles, scopes } from "~/core/scopes/schema/scopes";
import { users } from "~/core/users/schema";

/** A membership with whether it still counts (its end date has not passed). */
function withActive(membership: UserMembership | undefined) {
	return membership
		? { ...membership, active: isMembershipActive(membership) }
		: null;
}

/** Admin user management (`/admin/root/users`, root only). */
export const adminUsersService = {
	/**
	 * PRIVATE: all users with login email, platform role (their admin/moderator role on the
	 * root scope), membership tier, badges and last login, for the root admin users page only.
	 * Searches name, family name and email.
	 */
	async listWithEmailAndRole({
		search,
		limit,
		offset,
	}: {
		search: string;
		limit: number;
		offset: number;
	}) {
		const searchWhere = search
			? or(
					like(users.name, `%${search}%`),
					like(users.familyName, `%${search}%`),
					like(logins.email, `%${search}%`),
				)
			: undefined;

		const [countRows, rows] = await Promise.all([
			db
				.select({ total: sql<number>`COUNT(DISTINCT ${users.id})` })
				.from(users)
				.leftJoin(logins, eq(users.loginId, logins.id))
				.where(searchWhere),
			db
				.select({
					id: users.id,
					name: users.name,
					familyName: users.familyName,
					email: logins.email,
					city: users.city,
					countryCode: users.countryCode,
					createdAt: users.createdAt,
				})
				.from(users)
				.leftJoin(logins, eq(users.loginId, logins.id))
				.where(searchWhere)
				.orderBy(desc(users.createdAt))
				.limit(limit)
				.offset(offset),
		]);
		const total = Number(countRows[0]?.total ?? 0);

		const userIds = rows.map((u) => u.id);
		const [membershipRows, allBadges, lastLoginRows, rootRoleRows] =
			userIds.length
				? await Promise.all([
						db
							.select()
							.from(userMemberships)
							.where(inArray(userMemberships.userId, userIds)),
						badgesService.getAll(),
						db
							.select({
								userId: sessions.userId,
								lastLogin: sql<string>`MAX(${sessions.createdAt})`,
							})
							.from(sessions)
							.where(inArray(sessions.userId, userIds))
							.groupBy(sessions.userId),
						db
							.select({ userId: scopeRoles.userId, role: scopeRoles.role })
							.from(scopeRoles)
							.innerJoin(scopes, eq(scopes.id, scopeRoles.scopeId))
							.where(
								and(
									isNull(scopes.parentId),
									inArray(scopeRoles.userId, userIds),
									inArray(scopeRoles.role, ["admin", "moderator"]),
								),
							),
					])
				: [[], [], [], []];
		const platformRoleMap = new Map(
			rootRoleRows.map((r) => [r.userId, r.role]),
		);

		const membershipMap = new Map(membershipRows.map((m) => [m.userId, m]));
		const badgesByUser = new Map<string, typeof allBadges>();
		for (const badge of allBadges) {
			if (!userIds.includes(badge.userId)) continue;
			if (!badgesByUser.has(badge.userId)) badgesByUser.set(badge.userId, []);
			badgesByUser.get(badge.userId)?.push(badge);
		}
		const lastLoginMap = new Map(
			lastLoginRows.map((r) => [r.userId, r.lastLogin]),
		);

		return {
			total,
			users: rows.map(({ countryCode, ...u }) => ({
				...u,
				country: formatCountry(countryCode),
				membership: withActive(membershipMap.get(u.id)),
				badges: badgesByUser.get(u.id) ?? [],
				lastLogin: lastLoginMap.get(u.id) ?? null,
				/** The user's role on the root scope (a platform admin), if any. */
				platformRole: platformRoleMap.get(u.id) ?? null,
			})),
		};
	},
};
