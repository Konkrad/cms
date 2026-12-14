import { $, component$, useSignal, useTask$ } from "@qwik.dev/core";
import { Form, routeAction$, z, zod$ } from "@qwik.dev/router";
import type { FoundUser } from "~/contracts/users";
import {
	AdminTable,
	AdminTableGroup,
	Alert,
	Badge,
	Button,
	ConfirmButton,
	FilterRow,
	FormDialog,
	formatDate,
	Input,
	PersonPicker,
	ROW_MENU_DANGER,
	ROW_MENU_ITEM,
	RowMenu,
	SearchBar,
	Select,
	t,
	ViewSelect,
} from "~/core/ui";
import { TEAM_ROLES, type TeamRole } from "../schema/event-organizers";
import { attendanceService, parsePersonKey } from "../services/attendance";
import { requireAdminEvent } from "./event-guards";
import type { AdminPeopleData, PeopleShow } from "./people-data";
import {
	useAddToTeam,
	useInviteToTeam,
	useRemoveFromTeam,
	useWithdrawTeamInvite,
} from "./team";

/**
 * Marks or unmarks one signed-up person as having come (organisers and the scope's managers).
 * A scanned ticket stays scanned; only joins and manual marks can be undone.
 */
export const useMarkCame = routeAction$(
	async (data, event) => {
		const { user, event: target } = await requireAdminEvent(event);
		const person = parsePersonKey(data.person);
		// Only people signed up for this event can be marked (never a free-form id).
		if (!person || !(await attendanceService.isSignedUp(target.id, person)))
			return event.fail(400, {
				message: t("events.admin.people.unknownPerson"),
			});
		if (data.came === "1")
			await attendanceService.record(target.id, person, "manual", user.id);
		else await attendanceService.unmark(target.id, person);
		return { success: true };
	},
	zod$({ person: z.string().min(3).max(200), came: z.enum(["0", "1"]) }),
);

const VIA_LABEL = {
	scan: () => t("events.admin.people.viaScan"),
	join: () => t("events.admin.people.viaJoin"),
	manual: () => t("events.admin.people.viaManual"),
};

const SHOW_LABEL: Record<PeopleShow, () => string> = {
	all: () => t("events.admin.people.showAll"),
	came: () => t("events.admin.people.showCame"),
	notYet: () => t("events.admin.people.showNotYet"),
};

type Person =
	| AdminPeopleData["team"][number]
	| AdminPeopleData["people"][number];

const consent = (p: Person) =>
	p.photoConsentGiven === null
		? "–"
		: p.photoConsentGiven
			? t("events.admin.people.yes")
			: t("events.admin.people.no");

const signedUpLabel = (p: Person) =>
	p.signedUp === "ticket"
		? t("events.admin.people.ticket")
		: p.signedUp === "yes"
			? t("events.admin.people.saidYes")
			: "–";

const ROLE_LABEL: Record<"creator" | TeamRole, () => string> = {
	creator: () => t("events.admin.people.creator"),
	organiser: () => t("events.admin.people.organiser"),
	volunteer: () => t("events.admin.people.volunteer"),
	speaker: () => t("events.admin.people.speaker"),
	crew: () => t("events.admin.people.crew"),
};

/** "Make organiser", "Make volunteer", …: a row's ⋯ entry that sets the team role. */
const MAKE_LABEL: Record<TeamRole, () => string> = {
	organiser: () => t("events.admin.people.makeOrganiser"),
	volunteer: () => t("events.admin.people.makeVolunteer"),
	speaker: () => t("events.admin.people.makeSpeaker"),
	crew: () => t("events.admin.people.makeCrew"),
};

/** One CSV cell: quoted, inner quotes doubled. */
const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;

/**
 * One table of the event's people: the team (creator and organisers) first, then everyone signed
 * up (a ticket or a "yes"): whether they came (scanned, joined online or marked) with a button
 * to mark them, their food preference and photo consent. A row's ⋯ menu puts a member on
 * the team in a role (organiser, volunteer, speaker, crew) or takes them off it; "Add to team"
 * finds anyone else and can give them a free team ticket. Search and the "came"
 * filter are in the address (the loader filters); the export takes what is shown.
 */
export const AdminEventPeople = component$<{ data: AdminPeopleData }>(
	({ data }) => {
		const mark = useMarkCame();
		const addToTeam = useAddToTeam();
		const removeFromTeam = useRemoveFromTeam();
		const invite = useInviteToTeam();
		const withdraw = useWithdrawTeamInvite();
		const adding = useSignal(false);
		const picked = useSignal<FoundUser | null>(null);
		// Added: close the dialog. A refusal (no places left) keeps it open with the reason.
		useTask$(({ track }) => {
			const result = track(() => addToTeam.value);
			if (result && !result.failed) adding.value = false;
		});
		const filtered = data.search !== "" || data.show !== "all";

		const exportCsv = $(() => {
			const header = [
				t("events.admin.people.person"),
				t("events.admin.people.role"),
				t("events.admin.people.signedUp"),
				t("events.admin.people.came"),
				t("events.admin.people.food"),
				t("events.admin.people.photos"),
			];
			const rows = [...data.team, ...data.people].map((p) => [
				p.name,
				p.role ? ROLE_LABEL[p.role]() : "",
				p.signedUp ? signedUpLabel(p) : "",
				p.cameVia ? VIA_LABEL[p.cameVia]() : "",
				p.foodPreference ?? "",
				p.photoConsentGiven === null ? "" : consent(p),
			]);
			const csv = [header, ...rows]
				.map((r) => r.map((v) => cell(v)).join(","))
				.join("\n");
			const url = URL.createObjectURL(
				new Blob([csv], { type: "text/csv;charset=utf-8" }),
			);
			const a = document.createElement("a");
			a.href = url;
			a.download = `${data.event.title}.csv`;
			a.click();
			URL.revokeObjectURL(url);
		});

		/** A person's row; its ⋯ menu only when there is something to do. */
		const Row = (p: Person) => {
			// The creator's place is fixed; anyone else with an account can be given a role.
			const roles =
				data.canEditTeam && p.userId && p.role !== "creator"
					? TEAM_ROLES.filter((r) => r !== p.role)
					: [];
			const canRemove = data.canEditTeam && !!p.role && p.role !== "creator";
			return (
				<tr key={p.key}>
					<td>
						<span class="font-medium text-gray-900">{p.name}</span>
						{p.role && (
							<Badge
								variant={
									p.role === "creator" || p.role === "organiser"
										? "info"
										: "default"
								}
								class="ml-2"
								data-testid="team-role"
							>
								{ROLE_LABEL[p.role]()}
							</Badge>
						)}
						{!p.hasAccount && (
							<span class="ml-1 text-xs text-gray-500">
								{t("events.admin.people.noAccount")}
							</span>
						)}
					</td>
					<td class="text-gray-700">{signedUpLabel(p)}</td>
					<td class="text-gray-700">
						{p.cameVia ? VIA_LABEL[p.cameVia]() : "–"}
					</td>
					<td class="text-gray-700" data-testid="participant-food">
						{p.foodPreference ?? "–"}
					</td>
					<td class="text-gray-700" data-testid="participant-photo">
						{consent(p)}
					</td>
					<td class="text-right">
						<div class="flex items-center justify-end gap-2">
							{p.signedUp && p.cameVia !== "scan" && (
								<Form action={mark}>
									<input type="hidden" name="person" value={p.key} />
									<input
										type="hidden"
										name="came"
										value={p.cameVia ? "0" : "1"}
									/>
									<Button
										type="submit"
										variant={p.cameVia ? "secondary" : "primary"}
									>
										{p.cameVia
											? t("events.admin.people.unmark")
											: t("events.admin.people.mark")}
									</Button>
								</Form>
							)}
							{(roles.length > 0 || canRemove) && (
								<RowMenu name={p.name} testId="person-menu">
									{roles.map((role) => (
										<Form key={role} action={addToTeam}>
											<input type="hidden" name="userId" value={p.userId} />
											<input type="hidden" name="role" value={role} />
											<button type="submit" class={ROW_MENU_ITEM}>
												{MAKE_LABEL[role]()}
											</button>
										</Form>
									))}
									{canRemove && (
										<Form action={removeFromTeam}>
											<input type="hidden" name="userId" value={p.userId} />
											<ConfirmButton
												question={t(
													"events.admin.people.confirmRemoveFromTeam",
													{ name: p.name },
												)}
												label={t("events.admin.people.removeFromTeam")}
												class={ROW_MENU_DANGER}
											>
												{t("events.admin.people.removeFromTeam")}
											</ConfirmButton>
										</Form>
									)}
								</RowMenu>
							)}
						</div>
					</td>
				</tr>
			);
		};

		return (
			<section class="space-y-3" data-testid="event-people">
				<div class="flex flex-wrap items-end justify-between gap-3">
					<p class="text-sm text-gray-600" data-testid="who-came-count">
						{t("events.admin.people.count", {
							came: data.cameCount,
							count: data.signedUpCount,
						})}
						{(data.maybe > 0 || data.no > 0) &&
							` · ${t("events.admin.people.others", {
								maybe: data.maybe,
								no: data.no,
							})}`}
					</p>
					<div class="flex flex-wrap items-start gap-2">
						{data.canEditTeam && (
							<PersonPicker
								label={t("events.admin.people.addToTeam")}
								intro={t("events.admin.people.teamIntro")}
								placeholder={t("events.admin.people.findMember")}
								open={adding}
								picked={picked}
								testId="add-to-team"
							>
								{picked.value && (
									<Form action={addToTeam} class="space-y-3">
										<input
											type="hidden"
											name="userId"
											value={picked.value?.id}
										/>
										<Select
											id="team-role"
											name="role"
											label={t("events.admin.people.role")}
										>
											{TEAM_ROLES.map((role) => (
												<option key={role} value={role}>
													{ROLE_LABEL[role]()}
												</option>
											))}
										</Select>
										{data.ticketTypes.length > 0 && (
											<Select
												id="team-ticket"
												name="productId"
												label={t("events.admin.people.teamTicket")}
											>
												<option value="">
													{t("events.admin.people.noTicket")}
												</option>
												{data.ticketTypes.map((type) => (
													<option
														key={type.id}
														value={type.id}
														disabled={type.left < 1}
													>
														{t("events.admin.people.ticketWithPlaces", {
															name: type.name,
															count: type.left,
														})}
													</option>
												))}
											</Select>
										)}
										{addToTeam.value?.failed && (
											<Alert variant="error">{addToTeam.value.message}</Alert>
										)}
										<div class="flex justify-end">
											<Button type="submit">
												{t("events.admin.people.add")}
											</Button>
										</div>
									</Form>
								)}
							</PersonPicker>
						)}
						{data.canEditTeam && (
							<FormDialog
								label={t("events.admin.people.inviteByEmail")}
								submitLabel={t("events.admin.people.sendInvite")}
								action={invite}
								variant="secondary"
								testId="invite-to-team"
							>
								<p class="text-sm text-gray-600">
									{t("events.admin.people.inviteIntro")}
								</p>
								<Input
									id="invite-email"
									name="email"
									type="email"
									required
									label={t("events.admin.people.email")}
								/>
								<Select
									id="invite-role"
									name="role"
									label={t("events.admin.people.role")}
								>
									{TEAM_ROLES.map((role) => (
										<option key={role} value={role}>
											{ROLE_LABEL[role]()}
										</option>
									))}
								</Select>
								{data.ticketTypes.length > 0 && (
									<Select
										id="invite-ticket"
										name="productId"
										label={t("events.admin.people.teamTicket")}
									>
										<option value="">
											{t("events.admin.people.noTicket")}
										</option>
										{data.ticketTypes.map((type) => (
											<option
												key={type.id}
												value={type.id}
												disabled={type.left < 1}
											>
												{t("events.admin.people.ticketWithPlaces", {
													name: type.name,
													count: type.left,
												})}
											</option>
										))}
									</Select>
								)}
							</FormDialog>
						)}
						<Button href={data.scanHref}>
							{t("events.admin.people.scanTickets")}
						</Button>
						<Button type="button" variant="secondary" onClick$={exportCsv}>
							{t("events.admin.people.exportCsv")}
						</Button>
					</div>
				</div>

				<FilterRow>
					<SearchBar
						value={data.search}
						placeholder={t("events.admin.people.search")}
					/>
					<ViewSelect
						label={t("events.admin.people.came")}
						options={data.showOptions.map((o) => ({
							href: o.href,
							label: SHOW_LABEL[o.value](),
						}))}
						current={
							data.showOptions.find((o) => o.value === data.show)?.href ?? ""
						}
						testId="people-show"
					/>
				</FilterRow>

				<AdminTable
					testId="who-came"
					columns={[
						{ label: t("events.admin.people.person") },
						{ label: t("events.admin.people.signedUp") },
						{ label: t("events.admin.people.came") },
						{ label: t("events.admin.people.food") },
						{ label: t("events.admin.people.photos") },
						{ label: t("events.admin.people.actions"), srOnly: true },
					]}
				>
					<AdminTableGroup
						label={t("events.admin.people.team")}
						count={data.teamCount}
						colSpan={6}
						testId="team"
					>
						{data.team.map((p) => Row(p))}
					</AdminTableGroup>
					{data.invites.length > 0 && (
						<AdminTableGroup
							label={t("events.admin.people.invited")}
							count={data.invites.length}
							colSpan={6}
							testId="team-invites"
						>
							{data.invites.map((i) => (
								<tr key={i.id}>
									<td>
										<span class="font-medium text-gray-900">{i.email}</span>
										<Badge class="ml-2">{ROLE_LABEL[i.role]()}</Badge>
									</td>
									<td class="text-gray-700" colSpan={4}>
										{t("events.admin.people.invitedUntil", {
											date: formatDate(i.expiresAt, "date"),
										})}
										{i.ticketType && ` · ${i.ticketType}`}
									</td>
									<td class="text-right">
										<Form action={withdraw}>
											<input type="hidden" name="inviteId" value={i.id} />
											<ConfirmButton
												question={t("events.admin.people.confirmWithdraw", {
													email: i.email,
												})}
												label={t("events.admin.people.withdraw")}
												variant="secondary"
											>
												{t("events.admin.people.withdraw")}
											</ConfirmButton>
										</Form>
									</td>
								</tr>
							))}
						</AdminTableGroup>
					)}
					<AdminTableGroup
						label={t("events.admin.people.title")}
						count={data.people.length}
						colSpan={6}
						testId="signed-up"
						empty={
							data.people.length > 0
								? null
								: filtered
									? t("events.admin.people.noMatch")
									: t("events.admin.people.nobody")
						}
					>
						{data.people.map((p) => Row(p))}
					</AdminTableGroup>
				</AdminTable>
			</section>
		);
	},
);
