import { component$, useSignal, useTask$ } from "@qwik.dev/core";
import { Form, routeAction$, routeLoader$, z, zod$ } from "@qwik.dev/router";
import type { FoundUser } from "~/contracts/users";
import { formatDate, t } from "~/core/i18n";
import {
	ADMIN_ACCESS,
	canGrantRole,
	canManageScope,
	listMembers,
	requireScopeRole,
} from "~/core/scopes/access";
import { SCOPE_ROLES } from "~/core/scopes/schema/scopes";
import { scopesService } from "~/core/scopes/scopes.service";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import {
	AdminTable,
	AdminTableGroup,
	Alert,
	Badge,
	Button,
	ConfirmButton,
	FilterRow,
	PageHeader,
	PersonPicker,
	ROW_MENU_DANGER,
	RowMenu,
	SearchBar,
	Select,
	ViewSelect,
} from "~/core/ui";
import { buildProfileUrl } from "~/core/users/format";
import { usersService } from "~/core/users/users.service";

/**
 * Members and roles of the URL's scope. Public profiles only (no emails): representatives
 * have no users view, they see the members of their own scopes here.
 */
export const useScopeMembers = routeLoader$(async (event) => {
	const { user, scope } = await requireScopeRole(event, ADMIN_ACCESS);
	const includeBelow = event.url.searchParams.get("below") === "1";
	const search = event.url.searchParams.get("search")?.trim() ?? "";
	const [members, roleHolders, isAdminHere] = await Promise.all([
		listMembers(scope.id, { includeDescendants: includeBelow }),
		scopesService.listRoleHolders(scope.id),
		canManageScope(user, scope.id, "admin"),
	]);
	const card = (u: { id: string; name: string; familyName: string }) => ({
		id: u.id,
		name: `${u.name} ${u.familyName}`.trim(),
		profileUrl: buildProfileUrl(u),
	});
	// Where people live and when they last logged in, for the people who run the chapter.
	const activity = await usersService.getLocationAndLastLoginByIds([
		...new Set([...members, ...roleHolders].map((u) => u.id)),
	]);
	const joined = new Map(members.map((m) => [m.id, m.joinedAt]));
	const details = (id: string) => ({
		location: activity.get(id)?.location ?? null,
		lastLogin: activity.get(id)?.lastLogin ?? null,
		// The day they joined this chapter (role holders who are not members: none).
		joinedAt: joined.get(id) ?? null,
	});
	const needle = search.toLowerCase();
	const matches = (p: { name: string }) =>
		!needle || p.name.toLowerCase().includes(needle);
	const memberRows = members.map((m) => ({ ...card(m), ...details(m.id) }));
	const roleRows = roleHolders.map((r) => ({
		...card(r),
		...details(r.id),
		role: r.role,
	}));
	/** The address with "below" set or not, the search kept. */
	const belowHref = (below: boolean) => {
		const params = new URLSearchParams(event.url.searchParams);
		if (below) params.set("below", "1");
		else params.delete("below");
		const qs = params.toString();
		return qs ? `${event.url.pathname}?${qs}` : event.url.pathname;
	};
	return assertNoPrivateFields({
		scopeName: scope.name,
		includeBelow,
		belowHrefs: { own: belowHref(false), all: belowHref(true) },
		search,
		currentUserId: user.id,
		members: memberRows.filter(matches),
		memberCount: memberRows.length,
		roleHolders: roleRows.filter(matches),
		roleCount: roleRows.length,
		// Admins and moderators grant every role; representatives only "representative".
		grantableRoles: isAdminHere ? [...SCOPE_ROLES] : ["representative"],
	});
});

const userSchema = { userId: z.string().uuid() };

/** The target user must exist; returns false otherwise. */
const userExists = async (id: string) =>
	!!(await usersService.getPublicProfile(id));

export const useAddMember = routeAction$(async (data, event) => {
	const { scope } = await requireScopeRole(event, ADMIN_ACCESS);
	if (scope.parentId === null)
		return event.fail(400, {
			message: t("admin.members.everyoneBelongsToRoot"),
		});
	if (!(await userExists(data.userId)))
		return event.fail(404, { message: t("admin.members.userNotFound") });
	await scopesService.join(data.userId, scope.id);
	return { success: true };
}, zod$(userSchema));

export const useRemoveMember = routeAction$(async (data, event) => {
	const { scope } = await requireScopeRole(event, ADMIN_ACCESS);
	await scopesService.leave(data.userId, scope.id);
	return { success: true };
}, zod$(userSchema));

const roleSchema = { ...userSchema, role: z.enum(SCOPE_ROLES) };

export const useGrantRole = routeAction$(async (data, event) => {
	const { user, scope } = await requireScopeRole(event, ADMIN_ACCESS);
	if (!(await canGrantRole(user, scope.id, data.role)))
		throw event.error(403, "Forbidden");
	if (!(await userExists(data.userId)))
		return event.fail(404, { message: t("admin.members.userNotFound") });
	await scopesService.grantRole(data.userId, scope.id, data.role);
	return { success: true };
}, zod$(roleSchema));

export const useRevokeRole = routeAction$(async (data, event) => {
	const { user, scope } = await requireScopeRole(event, ADMIN_ACCESS);
	if (!(await canGrantRole(user, scope.id, data.role)))
		throw event.error(403, "Forbidden");
	// Nobody removes their own role (a root admin could lock everyone out).
	if (data.userId === user.id)
		return event.fail(400, { message: t("admin.members.cannotRevokeOwnRole") });
	await scopesService.revokeRole(data.userId, scope.id, data.role);
	return { success: true };
}, zod$(roleSchema));

/** Location, the day they joined and their last login: the same columns as the organisation's list. */
const PersonDetails = component$<{
	person: {
		location: string | null;
		joinedAt: string | null;
		lastLogin: string | null;
	};
}>(({ person }) => (
	<>
		<td class="whitespace-nowrap text-gray-500">{person.location ?? "–"}</td>
		<td class="whitespace-nowrap text-gray-500">
			{person.joinedAt ? formatDate(person.joinedAt) : "–"}
		</td>
		<td class="whitespace-nowrap text-gray-500">
			{person.lastLogin ? formatDate(person.lastLogin) : "–"}
		</td>
	</>
));

/**
 * One table, like every admin list: the role holders first, then the members (with or without
 * the chapters below), a ⋯ menu per row for taking a role away or removing someone, the search
 * and the level in the filter row, and "Add people" next to the title.
 */
export default component$(() => {
	const data = useScopeMembers();
	const addMember = useAddMember();
	const removeMember = useRemoveMember();
	const grant = useGrantRole();
	const revoke = useRevokeRole();
	const d = data.value;
	const adding = useSignal(false);
	const picked = useSignal<FoundUser | null>(null);
	// Added or given a role: close the dialog; a refusal stays in it.
	useTask$(({ track }) => {
		const result = track(() => addMember.value);
		if (result && !result.failed) adding.value = false;
	});
	useTask$(({ track }) => {
		const result = track(() => grant.value);
		if (result && !result.failed) adding.value = false;
	});
	const pickerError = [addMember, grant]
		.map((a) => a.value as { failed?: boolean; message?: string } | undefined)
		.find((v) => v?.failed)?.message;
	// Adding and granting show their refusals in the dialog.
	const errors = [removeMember, revoke]
		.map((a) => {
			const v = a.value as { failed?: boolean; message?: string } | undefined;
			return v?.failed ? (v.message ?? t("admin.members.invalidInput")) : null;
		})
		.filter((e): e is string => !!e);

	return (
		<div>
			<PageHeader
				title={t("admin.members.membersOf", { scopeName: d.scopeName })}
			>
				<PersonPicker
					q:slot="actions"
					label={t("admin.members.addPeople")}
					intro={t("admin.members.addIntro")}
					placeholder={t("admin.members.searchUsersByName2")}
					open={adding}
					picked={picked}
					testId="add-people"
				>
					{picked.value && (
						<div class="space-y-3">
							{pickerError && <Alert variant="error">{pickerError}</Alert>}
							<Form action={addMember} class="flex justify-end">
								<input type="hidden" name="userId" value={picked.value?.id} />
								<Button type="submit">{t("admin.members.addAsMember")}</Button>
							</Form>
							<Form
								action={grant}
								class="flex items-end justify-end gap-2 border-t border-gray-100 pt-3"
							>
								<input type="hidden" name="userId" value={picked.value?.id} />
								<Select name="role" label={t("admin.members.roleToGrant")}>
									{d.grantableRoles.map((role) => (
										<option key={role} value={role}>
											{role}
										</option>
									))}
								</Select>
								<Button type="submit" variant="secondary">
									{t("admin.members.grantRole")}
								</Button>
							</Form>
						</div>
					)}
				</PersonPicker>
			</PageHeader>

			{errors.map((e) => (
				<Alert key={e} variant="error" class="mb-4">
					{e}
				</Alert>
			))}

			<FilterRow>
				<SearchBar
					value={d.search}
					placeholder={t("admin.members.filterByName")}
				/>
				<ViewSelect
					label={t("admin.members.show")}
					options={[
						{ href: d.belowHrefs.own, label: t("admin.statistics.view.own") },
						{ href: d.belowHrefs.all, label: t("admin.statistics.view.all") },
					]}
					current={d.includeBelow ? d.belowHrefs.all : d.belowHrefs.own}
					testId="members-level"
				/>
			</FilterRow>

			<AdminTable
				testId="members-table"
				columns={[
					{ label: t("admin.members.person") },
					{ label: t("admin.users.location") },
					{ label: t("admin.members.joined") },
					{ label: t("admin.users.lastLogin") },
					{ label: t("admin.members.actions"), srOnly: true },
				]}
			>
				<AdminTableGroup
					label={t("admin.members.roles")}
					count={d.roleCount}
					colSpan={5}
					testId="role-holders"
					empty={
						d.roleHolders.length > 0
							? null
							: d.search
								? t("admin.members.noMatch")
								: t("admin.members.nobodyHoldsARoleOn")
					}
				>
					{d.roleHolders.map((r) => {
						const canRevoke =
							r.id !== d.currentUserId && d.grantableRoles.includes(r.role);
						return (
							<tr key={`${r.id}-${r.role}`}>
								<td>
									<a
										href={r.profileUrl}
										class="font-medium text-gray-900 hover:underline"
									>
										{r.name}
									</a>
									<Badge variant="info" class="ml-2">
										{r.role}
									</Badge>
								</td>
								<PersonDetails person={r} />
								<td class="text-right">
									{canRevoke && (
										<RowMenu name={r.name}>
											<Form action={revoke}>
												<input type="hidden" name="userId" value={r.id} />
												<input type="hidden" name="role" value={r.role} />
												<ConfirmButton
													question={t("admin.members.confirmRevoke", {
														name: r.name,
														role: r.role,
													})}
													label={t("admin.members.revoke")}
													class={ROW_MENU_DANGER}
												>
													{t("admin.members.revokeRole", { role: r.role })}
												</ConfirmButton>
											</Form>
										</RowMenu>
									)}
								</td>
							</tr>
						);
					})}
				</AdminTableGroup>
				<AdminTableGroup
					label={t("admin.members.membersGroup")}
					count={d.memberCount}
					colSpan={5}
					testId="members"
					empty={
						d.members.length > 0
							? null
							: d.search
								? t("admin.members.noMatch")
								: t("admin.members.noMembersYet")
					}
				>
					{d.members.map((m) => (
						<tr key={m.id}>
							<td>
								<a
									href={m.profileUrl}
									class="font-medium text-gray-900 hover:underline"
								>
									{m.name}
								</a>
							</td>
							<PersonDetails person={m} />
							<td class="text-right">
								{/* Members of the chapters below are removed there. */}
								{!d.includeBelow && (
									<RowMenu name={m.name}>
										<Form action={removeMember}>
											<input type="hidden" name="userId" value={m.id} />
											<ConfirmButton
												question={t("admin.members.confirmRemove", {
													name: m.name,
													scopeName: d.scopeName,
												})}
												label={t("admin.members.remove")}
												class={ROW_MENU_DANGER}
											>
												{t("admin.members.removeFromChapter", {
													scopeName: d.scopeName,
												})}
											</ConfirmButton>
										</Form>
									</RowMenu>
								)}
							</td>
						</tr>
					))}
				</AdminTableGroup>
			</AdminTable>
		</div>
	);
});
