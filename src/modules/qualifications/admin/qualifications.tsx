import { component$, useSignal } from "@qwik.dev/core";
import { Form, Link } from "@qwik.dev/router";
import {
	AdminTable,
	Button,
	ConfirmButton,
	FormDialog,
	formatDate,
	Input,
	Modal,
	PageHeader,
	ROW_MENU_DANGER,
	ROW_MENU_ITEM,
	RowMenu,
	Select,
	t,
} from "~/core/ui";
import {
	useCreateType,
	useDeleteType,
	useGenerateToken,
	useRevokeToken,
	useSetTypeFindable,
} from "./actions";
import type { AdminQualificationsData } from "./data";

export const AdminQualifications = component$<{
	data: AdminQualificationsData;
}>(({ data: loaded }) => {
	const data = { value: loaded };
	const createTypeAction = useCreateType();
	const deleteTypeAction = useDeleteType();
	const generateTokenAction = useGenerateToken();
	const revokeTokenAction = useRevokeToken();
	const setFindableAction = useSetTypeFindable();
	const activeTab = useSignal<"pending" | "all" | "types">("pending");
	// The type whose QR code dialog is open.
	const qrTypeId = useSignal<string | null>(null);
	const qrType = data.value.types.find((ty) => ty.id === qrTypeId.value);
	const qrCodes = qrType ? (data.value.tokensByType[qrType.id] ?? []) : [];

	const statusBadge = (status: string) => {
		const map: Record<string, string> = {
			pending: "bg-yellow-100 text-yellow-800",
			approved: "bg-green-100 text-green-800",
			rejected: "bg-red-100 text-red-800",
		};
		return `inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${map[status] ?? "bg-gray-100 text-gray-800"}`;
	};

	return (
		<div>
			<PageHeader
				title={t("qualifications.admin.qualifications.qualifications")}
			/>

			<div class="flex gap-2 mb-6 border-b">
				{(["pending", "all", "types"] as const).map((tab) => (
					<button
						key={tab}
						type="button"
						class={[
							"px-4 py-2 text-sm font-medium -mb-px border-b-2",
							activeTab.value === tab
								? "border-blue-600 text-blue-600"
								: "border-transparent text-gray-500 hover:text-gray-700",
						].join(" ")}
						onClick$={() => {
							activeTab.value = tab;
						}}
					>
						{tab === "pending"
							? t("qualifications.admin.qualifications.pending", {
									count: data.value.pending.length,
								})
							: tab === "all"
								? t("qualifications.admin.qualifications.allApplications")
								: t("qualifications.admin.qualifications.types")}
					</button>
				))}
			</div>

			{activeTab.value === "pending" && (
				<AdminTable
					empty={
						data.value.pending.length === 0
							? t("qualifications.admin.qualifications.noPendingQualifications")
							: null
					}
					columns={[
						{ label: t("qualifications.admin.qualifications.user") },
						{ label: t("qualifications.admin.qualifications.type") },
						{ label: t("qualifications.admin.qualifications.submitted") },
						{ label: t("qualifications.admin.qualifications.actions") },
					]}
				>
					<tbody>
						{data.value.pending.map((q) => (
							<tr key={q.id} class="hover:bg-gray-50">
								<td class="text-gray-900">
									{q.user.name} {q.user.familyName}
								</td>
								<td class="text-gray-700">{q.type.label}</td>
								<td class="text-gray-500">{q.createdAt.slice(0, 10)}</td>
								<td>
									<Link
										href={`${data.value.adminBase}/reviews`}
										class="text-green-600 hover:text-green-900 font-medium"
									>
										{t("qualifications.admin.qualifications.review")}
									</Link>
								</td>
							</tr>
						))}
					</tbody>
				</AdminTable>
			)}

			{activeTab.value === "all" && (
				<AdminTable
					empty={
						data.value.all.length === 0
							? t(
									"qualifications.admin.qualifications.noQualificationApplicationsYet",
								)
							: null
					}
					columns={[
						{ label: t("qualifications.admin.qualifications.user") },
						{ label: t("qualifications.admin.qualifications.type") },
						{ label: t("qualifications.admin.qualifications.status") },
						{ label: t("qualifications.admin.qualifications.notes") },
						{ label: t("qualifications.admin.qualifications.date") },
					]}
				>
					<tbody>
						{data.value.all.map((q) => (
							<tr key={q.id} class="hover:bg-gray-50">
								<td class="text-gray-900">
									{q.user.name} {q.user.familyName}
								</td>
								<td class="text-gray-700">{q.type.label}</td>
								<td>
									<span class={statusBadge(q.status)}>{q.status}</span>
								</td>
								<td class="text-gray-500">{q.notes ?? "—"}</td>
								<td class="text-gray-500">{q.createdAt.slice(0, 10)}</td>
							</tr>
						))}
					</tbody>
				</AdminTable>
			)}

			{activeTab.value === "types" && (
				<div class="space-y-8">
					<div class="flex justify-end">
						<FormDialog
							label={t(
								"qualifications.admin.qualifications.addQualificationType",
							)}
							submitLabel={t("qualifications.admin.qualifications.addType")}
							action={createTypeAction}
							testId="new-qualification-type"
						>
							<div>
								<Input
									id="qt-label"
									type="text"
									name="label"
									required
									placeholder={t(
										"qualifications.admin.qualifications.eGMasterSchoolGraduate",
									)}
									label={t("qualifications.admin.qualifications.label")}
								/>
							</div>
							<div>
								<Input
									id="qt-slug"
									type="text"
									name="slug"
									required
									placeholder={t(
										"qualifications.admin.qualifications.eGMasterSchool",
									)}
									label={t("qualifications.admin.qualifications.slug")}
								/>
							</div>
							<div>
								<Select
									id="qt-grantsMembershipTier"
									name="grantsMembershipTier"
									label={t(
										"qualifications.admin.qualifications.grantsMembershipTier",
									)}
								>
									<option value="associated">
										{t("qualifications.admin.qualifications.associated")}
									</option>
									<option value="full">
										{t("qualifications.admin.qualifications.full")}
									</option>
								</Select>
							</div>
							<label class="flex items-center gap-2 text-sm text-gray-700">
								<input type="checkbox" name="findableByMembers" />
								{t("qualifications.admin.qualifications.findableByMembers")}
							</label>
							<div>
								<Input
									id="qt-description"
									type="text"
									name="description"
									placeholder={t(
										"qualifications.admin.qualifications.shownOnUserProfile",
									)}
									label={t(
										"qualifications.admin.qualifications.descriptionOptional",
									)}
								/>
							</div>
						</FormDialog>
					</div>
					<AdminTable
						testId="qualification-types"
						columns={[
							{ label: t("qualifications.admin.qualifications.type") },
							{ label: t("qualifications.admin.qualifications.grants") },
							{
								label: t("qualifications.admin.qualifications.inDirectory"),
							},
							{ label: t("qualifications.admin.qualifications.qrCodes") },
							{
								label: t("qualifications.admin.qualifications.actions"),
								srOnly: true,
							},
						]}
						empty={
							data.value.types.length > 0
								? null
								: t(
										"qualifications.admin.qualifications.noQualificationTypesYet",
									)
						}
					>
						<tbody>
							{data.value.types.map((item) => {
								const codes = data.value.tokensByType[item.id] ?? [];
								return (
									<tr key={item.id} data-type={item.slug}>
										<td>
											<span class="font-medium text-gray-900">
												{item.label}
											</span>
											<span class="ml-2 font-mono text-xs text-gray-500">
												{item.slug}
											</span>
										</td>
										<td class="text-gray-600">
											{item.grantsMembershipTier === "full"
												? t("qualifications.admin.qualifications.full")
												: t("qualifications.admin.qualifications.associated")}
										</td>
										<td class="text-gray-600">
											{/* One value of the row, changed in place: who may find holders. */}
											<Form action={setFindableAction}>
												<input type="hidden" name="typeId" value={item.id} />
												<input
													type="hidden"
													name="findable"
													value={item.findableByMembers ? "0" : "1"}
												/>
												<label class="flex items-center gap-2">
													<input
														type="checkbox"
														checked={item.findableByMembers}
														data-testid="type-findable"
														onChange$={(_, el) => el.form?.requestSubmit()}
													/>
													{item.findableByMembers
														? t(
																"qualifications.admin.qualifications.membersAndManagers",
															)
														: t(
																"qualifications.admin.qualifications.managersOnly",
															)}
												</label>
											</Form>
										</td>
										<td class="text-gray-600">
											{codes.length > 0 ? (
												<button
													type="button"
													class="text-primary hover:underline"
													onClick$={() => {
														qrTypeId.value = item.id;
													}}
												>
													{t(
														"qualifications.admin.qualifications.activeCodes",
														{
															count: codes.length,
														},
													)}
												</button>
											) : (
												"–"
											)}
										</td>
										<td class="text-right">
											<RowMenu name={item.label}>
												<button
													type="button"
													class={ROW_MENU_ITEM}
													onClick$={(_, el) => {
														el.closest("details")?.removeAttribute("open");
														qrTypeId.value = item.id;
													}}
												>
													{t(
														"qualifications.admin.qualifications.createQrCode",
													)}
												</button>
												<Form action={deleteTypeAction}>
													<input type="hidden" name="typeId" value={item.id} />
													<ConfirmButton
														question={t(
															"qualifications.admin.qualifications.confirmDeleteType",
															{ label: item.label },
														)}
														label={t(
															"qualifications.admin.qualifications.deleteType",
														)}
														class={ROW_MENU_DANGER}
													>
														{t(
															"qualifications.admin.qualifications.deleteType",
														)}
													</ConfirmButton>
												</Form>
											</RowMenu>
										</td>
									</tr>
								);
							})}
						</tbody>
					</AdminTable>
				</div>
			)}

			{/* One dialog per type: create a verification QR code, and the ones still active. */}
			{qrType && (
				<Modal
					open
					onClose$={() => {
						qrTypeId.value = null;
					}}
					title={t("qualifications.admin.qualifications.qrCodesFor", {
						label: qrType.label,
					})}
					size="lg"
				>
					<div class="space-y-5" data-testid="qr-dialog">
						<Form
							action={generateTokenAction}
							class="flex flex-wrap items-end gap-2"
						>
							<input type="hidden" name="typeId" value={qrType.id} />
							<Input
								type="number"
								name="expiresInHours"
								value={4}
								min={1}
								max={72}
								label={t("qualifications.admin.qualifications.validForHours")}
							/>
							<Button type="submit">
								{t("qualifications.admin.qualifications.createQrCode")}
							</Button>
						</Form>
						<p class="text-xs text-gray-500">
							{t("qualifications.admin.qualifications.membersWhoScanTheQr")}
						</p>
						{qrCodes.length === 0 ? (
							<p class="text-sm text-gray-500">
								{t("qualifications.admin.qualifications.noActiveQrCodesFor")}
							</p>
						) : (
							<div class="flex flex-wrap gap-4">
								{qrCodes.map((tok) => (
									<div
										key={tok.id}
										class="rounded-lg border border-gray-200 bg-white p-4 text-center"
										data-testid="qr-code"
									>
										<img
											src={tok.qrDataUrl}
											alt={t(
												"qualifications.admin.qualifications.verificationQrCode",
											)}
											width={160}
											height={160}
											class="mx-auto block"
										/>
										<div class="mt-2 text-xs text-gray-500">
											{t("qualifications.admin.qualifications.expires", {
												expiresAt: formatDate(tok.expiresAt, "dateTime"),
											})}
										</div>
										<a
											href={tok.verifyUrl}
											target="_blank"
											class="mx-auto mt-1 block max-w-[160px] truncate text-xs text-primary hover:underline"
										>
											{tok.verifyUrl.replace(/^https?:\/\//, "")}
										</a>
										<Form action={revokeTokenAction} class="mt-2">
											<input type="hidden" name="tokenId" value={tok.id} />
											<ConfirmButton
												question={t(
													"qualifications.admin.qualifications.deactivateThisQrCode",
												)}
												label={t(
													"qualifications.admin.qualifications.deactivate",
												)}
												class="text-xs text-red-600 hover:underline"
											>
												{t("qualifications.admin.qualifications.deactivate")}
											</ConfirmButton>
										</Form>
									</div>
								))}
							</div>
						)}
					</div>
				</Modal>
			)}
		</div>
	);
});
