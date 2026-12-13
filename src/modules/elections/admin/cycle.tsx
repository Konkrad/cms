import { component$ } from "@qwik.dev/core";
import { Form, useLocation } from "@qwik.dev/router";
import {
	AdminTable,
	AdminTableGroup,
	AdminTabs,
	Alert,
	Badge,
	Button,
	ConfirmButton,
	CopyLinkButton,
	FormDialog,
	formatDate,
	Input,
	PageHeader,
	ROW_MENU_DANGER,
	RowMenu,
	TextArea,
	t,
} from "~/core/ui";
import {
	useAdvanceStatus,
	useCreatePosition,
	useDeletePosition,
	useSetVotingUrl,
} from "./actions";
import type { AdminCycleData } from "./data";
import { APPLICATION_STATUS, CYCLE_STATUS } from "./status";

const STATUS_NEXT: Record<string, string | null> = {
	draft: "open",
	open: "voting",
	voting: "closed",
	closed: null,
};

const STATUS_NEXT_LABEL: Record<string, string> = {
	draft: t("elections.admin.cycle.openForApplications"),
	open: t("elections.admin.cycle.closeApplicationsStartVoting"),
	voting: t("elections.admin.cycle.closeElection"),
};

/**
 * One election cycle: its status and the step that moves it on in the header, the voting link
 * while it votes, then tabs (in the address, `?tab=positions`) for the applications per
 * position and the positions themselves.
 */
export const AdminElectionCycle = component$<{ data: AdminCycleData }>(
	({ data }) => {
		const loc = useLocation();
		const advanceAction = useAdvanceStatus();
		const setVotingUrlAction = useSetVotingUrl();
		const deletePosAction = useDeletePosition();
		const createPosition = useCreatePosition();
		const tab =
			loc.url.searchParams.get("tab") === "positions"
				? "positions"
				: "applications";

		const { cycle, applications, adminBase } = data;
		const cycleUrl = `${adminBase}/elections/${cycle.id}`;
		const nextStatus = STATUS_NEXT[cycle.status];
		const nextLabel = nextStatus
			? (STATUS_NEXT_LABEL[cycle.status] ??
				t("elections.admin.cycle.setTo", { nextStatus }))
			: null;
		const status = CYCLE_STATUS[cycle.status];

		const appsByPosition = cycle.positions.map((pos) => ({
			position: pos,
			apps: applications.filter((a) => a.positionId === pos.id),
		}));
		const advanceError = advanceAction.value?.failed
			? (advanceAction.value as { error?: string }).error
			: undefined;

		return (
			<div>
				{/* The breadcrumbs lead back to the list. */}
				<PageHeader title={cycle.title} intro={cycle.description ?? undefined}>
					<div q:slot="actions" class="flex items-center gap-2">
						{status && <Badge variant={status.variant}>{status.label()}</Badge>}
						{data.publicUrl && (
							<>
								<Button href={data.publicUrl} variant="secondary">
									{t("elections.admin.cycle.viewOnSite")}
								</Button>
								<CopyLinkButton path={data.publicUrl} />
							</>
						)}
						{nextStatus && nextLabel && (
							<Form action={advanceAction}>
								<input type="hidden" name="cycleId" value={cycle.id} />
								<input type="hidden" name="status" value={nextStatus} />
								<ConfirmButton
									question={t("elections.admin.cycle.moveCycleTo", {
										nextStatus: CYCLE_STATUS[nextStatus]?.label() ?? nextStatus,
									})}
									label={nextLabel}
									tone="primary"
									variant="primary"
								>
									{nextLabel}
								</ConfirmButton>
							</Form>
						)}
					</div>
				</PageHeader>

				{advanceError && (
					<Alert variant="error" class="mb-4">
						{advanceError}
					</Alert>
				)}

				{(cycle.status === "voting" || cycle.status === "closed") && (
					<section class="mb-5 rounded-lg bg-white p-4 shadow-sm">
						<Form
							action={setVotingUrlAction}
							class="flex flex-wrap items-end gap-2"
						>
							<input type="hidden" name="cycleId" value={cycle.id} />
							<Input
								type="url"
								name="votingUrl"
								label={t("elections.admin.cycle.votingFormLink")}
								value={cycle.votingUrl ?? ""}
								placeholder={t(
									"elections.admin.cycle.httpsFormsExampleComVote",
								)}
								class="w-96 max-w-full"
							/>
							<Button type="submit">{t("elections.admin.cycle.save")}</Button>
						</Form>
						{cycle.votingUrl && (
							<p class="mt-2 text-sm text-gray-600">
								{t("elections.admin.cycle.membersWillSeeAVote")}
							</p>
						)}
					</section>
				)}

				<AdminTabs
					tabs={[
						{
							href: cycleUrl,
							label: t("elections.admin.cycle.applications", {
								count: applications.length,
							}),
							active: tab === "applications",
						},
						{
							href: `${cycleUrl}?tab=positions`,
							label: t("elections.admin.cycle.positions", {
								count: cycle.positions.length,
							}),
							active: tab === "positions",
						},
					]}
				/>

				{tab === "applications" && (
					<AdminTable
						columns={[
							{ label: t("elections.admin.cycle.applicant") },
							{ label: t("elections.admin.cycle.status") },
							{ label: t("elections.admin.cycle.note") },
							{ label: t("elections.admin.cycle.actions") },
						]}
						empty={
							cycle.positions.length === 0
								? t("elections.admin.cycle.addPositionsFirstToSee")
								: null
						}
					>
						{appsByPosition.map(({ position, apps }) => (
							<AdminTableGroup
								key={position.id}
								label={position.title}
								count={apps.length}
								colSpan={4}
								empty={
									apps.length === 0
										? t("elections.admin.cycle.noApplicationsYet")
										: null
								}
							>
								{apps.map((app) => {
									const appStatus = APPLICATION_STATUS[app.status];
									return (
										<tr key={app.id} class="align-top hover:bg-gray-50">
											<td class="text-gray-900">
												{app.user.name} {app.user.familyName}
												<div class="mt-1 text-xs text-gray-500">
													{formatDate(app.createdAt)}
												</div>
											</td>
											<td>
												{appStatus && (
													<Badge variant={appStatus.variant}>
														{appStatus.label()}
													</Badge>
												)}
											</td>
											<td class="text-gray-500">{app.adminNote ?? "—"}</td>
											<td>
												{app.status === "pending" && (
													<Button
														href={`${adminBase}/reviews`}
														variant="secondary"
													>
														{t("elections.admin.cycle.review")}
													</Button>
												)}
											</td>
										</tr>
									);
								})}
							</AdminTableGroup>
						))}
					</AdminTable>
				)}

				{tab === "positions" && (
					<div class="space-y-4">
						<AdminTable
							empty={
								cycle.positions.length === 0
									? t("elections.admin.cycle.noPositionsYet")
									: null
							}
							columns={[
								{ label: t("elections.admin.cycle.position") },
								{ label: t("elections.admin.cycle.description") },
								{ label: t("elections.admin.cycle.max") },
								{ label: t("elections.admin.cycle.actions") },
							]}
						>
							<tbody>
								{cycle.positions.map((pos) => (
									<tr key={pos.id} class="hover:bg-gray-50">
										<td class="font-medium text-gray-900">{pos.title}</td>
										<td class="text-gray-500">{pos.description ?? "—"}</td>
										<td class="text-gray-500">{pos.maxCandidates ?? "—"}</td>
										<td>
											{cycle.status === "draft" && (
												<RowMenu name={pos.title}>
													<Form action={deletePosAction}>
														<input
															type="hidden"
															name="positionId"
															value={pos.id}
														/>
														<ConfirmButton
															question={t(
																"elections.admin.cycle.deletePosition",
																{ title: pos.title },
															)}
															label={t("elections.admin.cycle.delete")}
															class={ROW_MENU_DANGER}
														>
															{t("elections.admin.cycle.delete")}
														</ConfirmButton>
													</Form>
												</RowMenu>
											)}
										</td>
									</tr>
								))}
							</tbody>
						</AdminTable>

						{cycle.status === "draft" ? (
							<FormDialog
								label={t("elections.admin.cycle.addPosition")}
								submitLabel={t("elections.admin.cycle.addPosition")}
								action={createPosition}
								testId="add-position"
							>
								<input type="hidden" name="cycleId" value={cycle.id} />
								<Input
									id="position-title"
									name="title"
									label={t("elections.admin.positionNew.positionTitle")}
									required
									placeholder={t("elections.admin.positionNew.eGTreasurer")}
								/>
								<TextArea
									name="description"
									label={t("elections.admin.positionNew.descriptionOptional")}
									rows={2}
								/>
								<Input
									type="number"
									name="maxCandidates"
									label={t("elections.admin.positionNew.maxCandidatesOptional")}
									min={1}
								/>
							</FormDialog>
						) : (
							<p class="text-sm text-gray-500">
								{t("elections.admin.cycle.positionsCanOnlyBeAdded")}
							</p>
						)}
					</div>
				)}
			</div>
		);
	},
);
