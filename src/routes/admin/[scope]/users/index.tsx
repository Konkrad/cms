import { component$ } from "@qwik.dev/core";
import {
	Form,
	Link,
	routeAction$,
	routeLoader$,
	z,
	zod$,
} from "@qwik.dev/router";
import { Button, Input } from "~/components/ui";
import { AdminTable } from "~/components/ui/AdminTable/AdminTable";
import { Select } from "~/components/ui/Select/Select";
import { ConfirmButton } from "~/core/admin/ConfirmButton/ConfirmButton";
import {
	FilterRow,
	PageHeader,
	ROW_MENU_DANGER,
	ROW_MENU_ITEM,
	RowMenu,
} from "~/core/admin/Frame/Frame";
import { PAGE_SIZE, Pagination } from "~/core/admin/Pagination/Pagination";
import { SearchBar } from "~/core/admin/SearchBar/SearchBar";
import { badgesService } from "~/core/badges/badges.service";
import { formatDate, t } from "~/core/i18n";
import { membershipsService } from "~/core/memberships/memberships.service";
import { adminUrl } from "~/core/router/scope-path";
import { requireSystemAdmin } from "~/core/scopes/access";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { adminUsersService } from "~/core/users/admin-users.service";

/** All users (root only; scopes below show their members on the members page). */
export const useUsers = routeLoader$(async (event) => {
	const { scope } = await requireSystemAdmin(event);
	const { url } = event;
	const search = url.searchParams.get("search")?.trim() ?? "";
	const page = Math.max(
		1,
		parseInt(url.searchParams.get("page") ?? "1", 10) || 1,
	);
	const offset = (page - 1) * PAGE_SIZE;
	const definitions = await badgesService.getDefinitions();

	const { users, total } = await adminUsersService.listWithEmailAndRole({
		search,
		limit: PAGE_SIZE,
		offset,
	});

	return assertNoPrivateFields({
		// Searched by email, but the list does not show it (like a chapter's member list).
		users: users.map(({ email: _email, ...u }) => u),
		total,
		page,
		pageSize: PAGE_SIZE,
		base: adminUrl(scope.path),
		definitions,
		search,
	});
});

export const useSetTier = routeAction$(
	async (data, event) => {
		const { user: admin } = await requireSystemAdmin(event);
		// No field: the stored end date stays; an empty field: no end date.
		const expiresAt =
			data.expiresAt === undefined
				? undefined
				: data.expiresAt === ""
					? null
					: new Date(data.expiresAt).toISOString();
		await membershipsService.setTier(
			data.userId,
			data.tier,
			admin.id,
			undefined,
			expiresAt,
		);
		return { success: true };
	},
	zod$({
		userId: z.string().uuid(),
		tier: z.enum(["associated", "full"]),
		expiresAt: z
			.string()
			.regex(/^\d{4}-\d{2}-\d{2}$/)
			.or(z.literal(""))
			.optional(),
	}),
);

export const useRemoveMembership = routeAction$(
	async (data, event) => {
		await requireSystemAdmin(event);
		await membershipsService.removeMembership(data.userId);
		return { success: true };
	},
	zod$({ userId: z.string().uuid() }),
);

export const useGrantBadge = routeAction$(
	async (data, event) => {
		const { user: admin } = await requireSystemAdmin(event);
		await badgesService.grantFromDefinition(
			data.userId,
			data.definitionId,
			admin.id,
		);
		return { success: true };
	},
	zod$({
		userId: z.string().uuid(),
		definitionId: z.string().uuid(),
	}),
);

export const useRevokeBadge = routeAction$(
	async (data, event) => {
		await requireSystemAdmin(event);
		await badgesService.revoke(data.userId, data.slug);
		return { success: true };
	},
	zod$({ userId: z.string().uuid(), slug: z.string().min(1) }),
);

export default component$(() => {
	const data = useUsers();
	const setTierAction = useSetTier();
	const removeAction = useRemoveMembership();
	const grantBadgeAction = useGrantBadge();
	const revokeBadgeAction = useRevokeBadge();

	const totalPages = Math.ceil(data.value.total / data.value.pageSize);

	return (
		<div>
			<PageHeader title={t("admin.users.allUsers")}>
				<Button
					q:slot="actions"
					variant="secondary"
					href={`${data.value.base}/badges`}
				>
					{t("admin.users.manageBadges")}
				</Button>
			</PageHeader>
			<FilterRow>
				<SearchBar
					value={data.value.search}
					placeholder={t("admin.users.searchByNameOrEmail")}
				/>
			</FilterRow>

			{data.value.definitions.length === 0 && (
				<div class="mb-4 p-3 bg-amber-50 border border-amber-200 rounded text-amber-800 text-sm">
					{t("admin.users.noBadgeDefinitionsYet")}{" "}
					<a href={`${data.value.base}/badges`} class="underline font-medium">
						{t("admin.users.addSomeBadges")}
					</a>{" "}
					{t("admin.users.beforeYouCanAssignThem")}
				</div>
			)}

			<AdminTable
				columns={[
					{ label: t("admin.users.name") },
					{ label: t("admin.users.location") },
					{ label: t("admin.users.joined") },
					{ label: t("admin.users.lastLogin") },
					{ label: t("admin.frame.actions"), srOnly: true },
				]}
				empty={
					data.value.users.length > 0
						? null
						: data.value.search
							? t("admin.users.noUsersFoundFor", { search: data.value.search })
							: t("admin.users.noUsersFound")
				}
			>
				<tbody>
					{data.value.users.map((user) => (
						<tr key={user.id} class="hover:bg-gray-50 align-top">
							<td class="whitespace-nowrap">
								<Link
									href={`/users/${user.id}`}
									class="text-sm font-medium text-blue-600 hover:underline"
								>
									{user.name} {user.familyName}
								</Link>
								{user.platformRole && (
									<span class="ml-2 px-1.5 py-0.5 text-xs rounded bg-purple-100 text-purple-700 capitalize">
										{user.platformRole}
									</span>
								)}
							</td>
							<td class="whitespace-nowrap text-sm text-gray-500">
								{[user.city, user.country].filter(Boolean).join(", ") || "—"}
							</td>
							<td class="whitespace-nowrap text-sm text-gray-500">
								{formatDate(user.createdAt)}
							</td>
							<td class="whitespace-nowrap text-sm text-gray-500">
								{user.lastLogin ? formatDate(user.lastLogin) : "—"}
							</td>
							<td class="whitespace-nowrap text-right">
								<RowMenu
									name={`${user.name} ${user.familyName}`}
									testId="user-menu"
									wide
								>
									<div class="px-3 py-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wide">
										{t("admin.users.membership")}
									</div>
									{user.membership && (
										<>
											<div
												class="px-4 pb-1 text-sm text-gray-600"
												data-testid="membership-status"
											>
												{user.membership.tier === "full"
													? t("admin.users.tierFull")
													: t("admin.users.tierAssociated")}
												{" · "}
												{!user.membership.expiresAt
													? t("admin.users.noEndDate")
													: user.membership.active
														? t("admin.users.membershipEndsOn", {
																date: formatDate(user.membership.expiresAt),
															})
														: t("admin.users.membershipEnded", {
																date: formatDate(user.membership.expiresAt),
															})}
											</div>
											<Form
												action={setTierAction}
												class="px-4 pb-2 flex items-end gap-2"
											>
												<input type="hidden" name="userId" value={user.id} />
												<input
													type="hidden"
													name="tier"
													value={user.membership.tier}
												/>
												<Input
													type="date"
													name="expiresAt"
													label={t("admin.users.endDate")}
													value={user.membership.expiresAt?.slice(0, 10) ?? ""}
													class="text-sm py-1"
												/>
												<button
													type="submit"
													class="text-sm text-blue-600 hover:underline pb-1.5"
												>
													{t("admin.users.saveEndDate")}
												</button>
											</Form>
										</>
									)}
									<Form action={setTierAction}>
										<input type="hidden" name="userId" value={user.id} />
										<input type="hidden" name="tier" value="associated" />
										<button type="submit" class={ROW_MENU_ITEM}>
											{t("admin.users.setAssociatedMember")}
										</button>
									</Form>
									<Form action={setTierAction}>
										<input type="hidden" name="userId" value={user.id} />
										<input type="hidden" name="tier" value="full" />
										<button type="submit" class={ROW_MENU_ITEM}>
											{t("admin.users.setFullMember")}
										</button>
									</Form>
									{user.membership && (
										<Form action={removeAction}>
											<input type="hidden" name="userId" value={user.id} />
											<ConfirmButton
												question={t("admin.users.confirmRemoveMembership", {
													name: `${user.name} ${user.familyName}`,
												})}
												label={t("admin.users.removeMembership")}
												class={ROW_MENU_DANGER}
											>
												{t("admin.users.removeMembership")}
											</ConfirmButton>
										</Form>
									)}
									<div class="border-t border-gray-100 my-1" />
									<div class="px-3 py-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wide">
										{t("admin.users.badges")}
									</div>
									{user.badges.length > 0 && (
										<div class="px-4 pb-2 flex flex-wrap gap-1">
											{user.badges.map((badge) => (
												<span
													key={badge.id}
													class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs bg-indigo-50 text-indigo-700 border border-indigo-100"
												>
													{badge.label}
													{badge.source === "manual" && (
														<Form action={revokeBadgeAction} class="inline">
															<input
																type="hidden"
																name="userId"
																value={user.id}
															/>
															<input
																type="hidden"
																name="slug"
																value={badge.slug}
															/>
															<button
																type="submit"
																class="ml-0.5 text-indigo-400 hover:text-red-500 leading-none"
																title={t("admin.users.revokeBadge")}
															>
																×
															</button>
														</Form>
													)}
												</span>
											))}
										</div>
									)}
									{data.value.definitions.length > 0 && (
										<Form
											action={grantBadgeAction}
											class="px-4 pb-3 flex gap-1"
										>
											<input type="hidden" name="userId" value={user.id} />
											<Select
												name="definitionId"
												aria-label={t("admin.users.badges")}
											>
												{data.value.definitions.map((def) => (
													<option key={def.id} value={def.id}>
														{def.label}
													</option>
												))}
											</Select>
											<Button type="submit" variant="secondary">
												{t("admin.users.assign")}
											</Button>
										</Form>
									)}
								</RowMenu>
							</td>
						</tr>
					))}
				</tbody>
				<Pagination
					q:slot="footer"
					page={data.value.page}
					totalPages={totalPages}
					total={data.value.total}
					pageSize={data.value.pageSize}
				/>
			</AdminTable>
		</div>
	);
});
