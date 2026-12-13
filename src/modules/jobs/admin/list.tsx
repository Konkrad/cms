import { component$ } from "@qwik.dev/core";
import { Form, Link, routeAction$, z, zod$ } from "@qwik.dev/router";
import { requireModuleAdmin, requireWithinScope } from "~/core";
import {
	AdminTable,
	ConfirmButton,
	FilterRow,
	formatDate,
	PageHeader,
	Pagination,
	ROW_MENU_DANGER,
	RowMenu,
	SearchBar,
	t,
} from "~/core/ui";
import { jobsService } from "../service";
import type { AdminJobsData } from "./list-data";

export const useDeleteJob = routeAction$(
	async (data, event) => {
		const { scope } = await requireModuleAdmin(event, { module: "jobs" });
		await requireWithinScope(
			event,
			scope,
			await jobsService.getById(data.jobId),
		);
		await jobsService.delete(data.jobId);
		return { success: true };
	},
	zod$({ jobId: z.string().uuid() }),
);

export const AdminJobsList = component$<{ data: AdminJobsData }>(({ data }) => {
	const deleteAction = useDeleteJob();
	const now = new Date();
	const totalPages = Math.ceil(data.total / data.pageSize);

	return (
		<div>
			<PageHeader title={t("jobs.admin.list.jobs")} />
			<FilterRow>
				<SearchBar
					value={data.search}
					placeholder={t("jobs.admin.list.searchByTitleOrLocation")}
				/>
			</FilterRow>

			<AdminTable
				empty={
					data.jobs.length === 0
						? data.search
							? t("jobs.admin.list.noJobsMatching", { search: data.search })
							: t("jobs.admin.list.noJobPostingsYet")
						: null
				}
				columns={[
					{ label: t("jobs.admin.list.job") },
					{ label: t("jobs.admin.list.suggestedBy") },
					{ label: t("jobs.admin.list.location") },
					{ label: t("jobs.admin.list.expires") },
					{ label: t("jobs.admin.list.status") },
					{ label: t("jobs.admin.list.actions") },
				]}
			>
				<tbody>
					{data.jobs.map((job) => {
						const isExpired = new Date(job.expiresAt) < now;
						const locationLabel =
							job.locationType === "on-site"
								? [job.city, job.country].filter(Boolean).join(", ") ||
									t("jobs.admin.list.onSiteHybrid")
								: job.locationType === "remote-eu"
									? t("jobs.admin.list.remoteEu")
									: t("jobs.admin.list.remote", { value: job.country ?? "" });

						return (
							<tr key={job.id} class="hover:bg-gray-50">
								<td>
									<div class="text-sm font-medium text-gray-900">
										{job.title}
									</div>
								</td>
								<td class="whitespace-nowrap text-gray-700">
									{job.user?.name} {job.user?.familyName}
								</td>
								<td class="whitespace-nowrap text-gray-700">{locationLabel}</td>
								<td class="whitespace-nowrap">
									<span
										class={
											isExpired ? "text-red-600 font-medium" : "text-gray-700"
										}
									>
										{isExpired ? t("jobs.admin.list.expired") : ""}
										{formatDate(job.expiresAt)}
									</span>
								</td>
								<td class="whitespace-nowrap">
									<span
										class={[
											"inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium",
											job.status === "approved"
												? "bg-green-100 text-green-800"
												: "bg-yellow-100 text-yellow-800",
										].join(" ")}
									>
										{job.status === "approved"
											? t("jobs.admin.list.approved")
											: job.reviewStatus === "rejected"
												? t("jobs.admin.list.rejected")
												: t("jobs.admin.list.pending")}
									</span>
								</td>
								<td class="whitespace-nowrap font-medium">
									<div class="flex items-center gap-4">
										{job.reviewStatus === "in_review" && (
											<Link
												href={`${data.adminBase}/reviews`}
												class="text-green-600 hover:text-green-900"
											>
												{t("jobs.admin.list.review")}
											</Link>
										)}
										<Link
											href={`${data.adminBase}/jobs/${job.id}/edit`}
											class="text-blue-600 hover:text-blue-900"
										>
											{t("jobs.admin.list.edit")}
										</Link>
										<RowMenu name={job.title}>
											<Form action={deleteAction}>
												<input type="hidden" name="jobId" value={job.id} />
												<ConfirmButton
													question={t("jobs.admin.list.deleteThisJobPosting")}
													label={t("jobs.admin.list.delete")}
													class={ROW_MENU_DANGER}
												>
													{t("jobs.admin.list.delete")}
												</ConfirmButton>
											</Form>
										</RowMenu>
									</div>
								</td>
							</tr>
						);
					})}
				</tbody>
				<Pagination
					q:slot="footer"
					page={data.page}
					totalPages={totalPages}
					total={data.total}
					pageSize={data.pageSize}
				/>
			</AdminTable>
		</div>
	);
});
