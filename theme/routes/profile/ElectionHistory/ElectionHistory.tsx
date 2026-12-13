import { component$ } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import { t } from "~/contracts/i18n";
import type { ProfileElectionGroup } from "~/contracts/profile";
import { PrivacyBadge } from "~theme/shared/PrivacyBadge/PrivacyBadge";

const statusCls = (status: string) => {
	if (status === "approved") return "bg-success-bg text-success";
	if (status === "rejected") return "bg-error-bg text-error";
	return "bg-warning-bg text-warning";
};

/** The owner's election applications by election, with status and feedback (elections module, own profile only). */
export const ElectionHistory = component$<{ groups: ProfileElectionGroup[] }>(
	({ groups }) =>
		groups.length === 0 ? null : (
			<section
				id="elections"
				class="border-l-4 border-info-border bg-info-bg/40 rounded-r-lg pl-4 py-4"
			>
				<div class="flex items-center gap-2 mb-3">
					<h2 class="text-xl font-semibold text-text">
						{t("theme.userProfile.electionHistory")}
					</h2>
					<PrivacyBadge />
				</div>
				<div class="space-y-3">
					{groups.map((group) => (
						<div
							key={group.title}
							class="border border-border rounded-lg overflow-hidden bg-white"
						>
							<div class="px-4 py-2 bg-bg border-b text-sm font-medium text-text-secondary flex items-center justify-between">
								<span>{group.title}</span>
								<Link
									href={group.url}
									class="text-xs text-primary hover:text-primary"
								>
									{t("theme.myApplications.viewElection")}
								</Link>
							</div>
							<ul class="divide-y divide-gray-100">
								{group.apps.map((app) => (
									<li key={app.id} class="px-4 py-3">
										<div class="flex items-center justify-between">
											<div>
												<div class="text-sm text-text">
													{app.position.title}
												</div>
												<div class="text-xs text-text-muted mt-0.5">
													{app.appliedOn}
												</div>
											</div>
											<span
												class={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${statusCls(app.status)}`}
											>
												{app.statusLabel}
											</span>
										</div>
										{app.adminNote && (
											<div class="mt-2 text-sm text-text-secondary bg-error-bg border border-error-border rounded px-3 py-2">
												<span class="font-medium">
													{t("theme.myApplications.feedback")}{" "}
												</span>
												{app.adminNote}
											</div>
										)}
									</li>
								))}
							</ul>
						</div>
					))}
				</div>
			</section>
		),
);
