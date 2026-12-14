import { defineRelations } from "drizzle-orm/relations";
import { logins } from "../auth/schema/logins";
import { sessions } from "../auth/schema/sessions";
import { badgeDefinitions } from "../badges/schema/badge-definitions";
import { userBadges } from "../badges/schema/user-badges";
import { articles } from "../content/schema/articles";
import { menuItems } from "../content/schema/menu-items";
import { notes } from "../content/schema/notes";
import { pages } from "../content/schema/pages";
import { contentTombstones } from "../content/schema/tombstones";
import { formResults } from "../forms/schema/form-results";
import { forms } from "../forms/schema/forms";
import {
	profileValueSources,
	profileValues,
} from "../forms/schema/profile-values";
import { userMemberships } from "../memberships/schema";
import {
	notificationOutbox,
	notificationPreferences,
	userUpdates,
} from "../notifications/schema";
import { paymentEvents, payments } from "../payments/schema";
import { moduleTables, withModuleRelations } from "../registry/schemas";
import { userRequirements } from "../requirements/schema";
import { reviews } from "../reviews/schema";
import { redirects } from "../router/schema";
import { handlerCalls, scheduleRuns } from "../scheduler/schema";
import { scopeMemberships, scopeRoles, scopes } from "../scopes/schema/scopes";
import {
	articleSearchIndex,
	noteSearchIndex,
	personSearchIndex,
} from "../search/schema";
import { users } from "../users/schema";

export * from "../auth/schema/logins";
export * from "../auth/schema/sessions";
export * from "../badges/schema/badge-definitions";
export * from "../badges/schema/user-badges";
export * from "../content/schema/articles";
export * from "../content/schema/menu-items";
export * from "../content/schema/notes";
export * from "../content/schema/pages";
export * from "../content/schema/shared";
export * from "../content/schema/tombstones";
export * from "../forms/schema/form-results";
export * from "../forms/schema/forms";
export * from "../forms/schema/profile-values";
export * from "../memberships/schema";
export * from "../notifications/schema";
export * from "../payments/schema";
export * from "../registry/schemas";
export * from "../requirements/schema";
export * from "../reviews/schema";
export * from "../router/schema";
export * from "../scheduler/schema";
export * from "../scopes/schema/scopes";
export * from "../search/schema";
export * from "../users/schema";

export const schemaRelations = defineRelations(
	{
		logins,
		menuItems,
		pages,
		sessions,
		users,
		notes,
		articles,
		contentTombstones,
		forms,
		formResults,
		profileValues,
		profileValueSources,
		userMemberships,
		notificationOutbox,
		notificationPreferences,
		userUpdates,
		redirects,
		scheduleRuns,
		handlerCalls,
		articleSearchIndex,
		noteSearchIndex,
		personSearchIndex,
		payments,
		paymentEvents,
		reviews,
		userRequirements,
		badgeDefinitions,
		userBadges,
		scopes,
		scopeRoles,
		scopeMemberships,
		...moduleTables,
	},
	(r) => {
		const {
			sessions,
			users,
			notes,
			articles,
			forms,
			formResults,
			menuItems,
			pages,
			userMemberships,
			badgeDefinitions,
			userBadges,
			scopes,
			scopeRoles,
			scopeMemberships,
			one,
			many,
		} = r;
		return withModuleRelations(
			{
				menuItems: {
					page: one.pages({
						from: menuItems.pageId,
						to: pages.id,
						optional: true,
					}),
				},
				pages: {
					menuItem: one.menuItems({
						from: pages.id,
						to: menuItems.pageId,
						optional: true,
					}),
				},
				sessions: {
					user: one.users({ from: sessions.userId, to: users.id }),
				},
				notes: {
					author: one.users({
						from: notes.authorId,
						to: users.id,
						optional: false,
					}),
					scope: one.scopes({ from: notes.scopeId, to: scopes.id }),
				},
				articles: {
					author: one.users({
						from: articles.authorId,
						to: users.id,
						optional: false,
					}),
					scope: one.scopes({ from: articles.scopeId, to: scopes.id }),
				},
				formResults: {
					form: one.forms({
						from: formResults.formId,
						to: forms.id,
						optional: false,
					}),
					user: one.users({ from: formResults.userId, to: users.id }),
				},
				userMemberships: {
					user: one.users({
						from: userMemberships.userId,
						to: users.id,
						optional: false,
					}),
					granter: one.users({ from: userMemberships.grantedBy, to: users.id }),
				},
				userBadges: {
					user: one.users({
						from: userBadges.userId,
						to: users.id,
						optional: false,
					}),
					granter: one.users({ from: userBadges.grantedBy, to: users.id }),
				},
				scopes: {
					parent: one.scopes({ from: scopes.parentId, to: scopes.id }),
					children: many.scopes({ from: scopes.id, to: scopes.parentId }),
					roles: many.scopeRoles({ from: scopes.id, to: scopeRoles.scopeId }),
					memberships: many.scopeMemberships({
						from: scopes.id,
						to: scopeMemberships.scopeId,
					}),
				},
				scopeRoles: {
					user: one.users({
						from: scopeRoles.userId,
						to: users.id,
						optional: false,
					}),
					scope: one.scopes({
						from: scopeRoles.scopeId,
						to: scopes.id,
						optional: false,
					}),
				},
				scopeMemberships: {
					user: one.users({
						from: scopeMemberships.userId,
						to: users.id,
						optional: false,
					}),
					scope: one.scopes({
						from: scopeMemberships.scopeId,
						to: scopes.id,
						optional: false,
					}),
				},
				users: {
					scopeRoles: many.scopeRoles({
						from: users.id,
						to: scopeRoles.userId,
					}),
					scopeMemberships: many.scopeMemberships({
						from: users.id,
						to: scopeMemberships.userId,
					}),
					notes: many.notes({ from: users.id, to: notes.authorId }),
					articles: many.articles({ from: users.id, to: articles.authorId }),
					sessions: many.sessions({ from: users.id, to: sessions.userId }),
					membership: many.userMemberships({
						from: users.id,
						to: userMemberships.userId,
					}),
					badges: many.userBadges({ from: users.id, to: userBadges.userId }),
				},
			},
			r,
		);
	},
);
