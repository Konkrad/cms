import { $, component$, useSignal } from "@qwik.dev/core";
import { routeAction$, z, zod$ } from "@qwik.dev/router";
import { format } from "date-fns";
import {
	allowedVisibilities,
	requireModuleAdmin,
	requireWithinScope,
} from "~/core";
import {
	Alert,
	Button,
	FormCard,
	ImageUploader,
	Input,
	PageHeader,
	TextArea,
	t,
} from "~/core/ui";
import { dealsService } from "../service";
import { AccessFields } from "./AccessFields";
import type { AdminDealData } from "./edit-data";
import { StepsEditor } from "./StepsEditor";

export const useUpdateDeal = routeAction$(
	async (data, event) => {
		const { user, scope, adminBase } = await requireModuleAdmin(event, {
			module: "deals",
		});
		const deal = await dealsService.getById(event.params.id);
		await requireWithinScope(event, scope, deal);
		if (
			!(await allowedVisibilities(user, deal!.scopeId)).includes(
				data.visibility,
			)
		)
			return { failed: true };

		const steps = JSON.parse(data.steps || "[]");

		await dealsService.update(event.params.id, {
			name: data.name,
			description: data.description || null,
			logo: data.logo || null,
			validUntil: data.validUntil
				? new Date(data.validUntil).toISOString()
				: null,
			steps,
			visibility: data.visibility,
			requiredMembershipTier: data.requiredMembershipTier || null,
		} as any);

		throw event.redirect(303, `${adminBase}/deals`);
	},
	zod$({
		name: z.string().min(1, t("deals.admin.edit.nameIsRequired")),
		description: z.string().optional(),
		logo: z.string().optional(),
		validUntil: z.string().optional(),
		visibility: z
			.enum(["public", "members", "representatives"])
			.default("public"),
		requiredMembershipTier: z.enum(["", "associated", "full"]).default(""),
		steps: z.string().default("[]"),
	}),
);

export const AdminDealEdit = component$<{ data: AdminDealData }>(
	({ data: loaded }) => {
		const updateAction = useUpdateDeal();
		const isSubmitting = useSignal(false);
		// This page's form (the page also has others, e.g. a search box).
		const formRef = useSignal<HTMLFormElement>();
		const triggerUpload = useSignal(false);
		const showLogoUploader = useSignal(!loaded.deal.logo);

		const handleSubmit = $(() => {
			isSubmitting.value = true;
			if (showLogoUploader.value) {
				triggerUpload.value = true;
			} else {
				const form = formRef.value;
				if (form) updateAction.submit(new FormData(form));
			}
		});

		const onUploadSettled = $(() => {
			const form = formRef.value;
			if (form) updateAction.submit(new FormData(form));
		});

		const deal = loaded.deal;
		const validUntilDate = deal.validUntil
			? format(new Date(deal.validUntil), "yyyy-MM-dd")
			: "";

		return (
			<div>
				<PageHeader title={t("deals.admin.edit.editDeal")} />

				<FormCard>
					<form
						ref={formRef}
						preventdefault:submit
						onSubmit$={handleSubmit}
						class="space-y-6"
					>
						<Input
							name="name"
							label={t("deals.admin.edit.name")}
							required
							value={deal.name}
						/>

						<TextArea
							name="description"
							label={t("deals.admin.edit.description")}
							rows={3}
							value={deal.description ?? ""}
						/>

						<div>
							<p class="text-sm font-medium text-gray-700 mb-1">
								{t("deals.admin.edit.logoSvgOptional")}
							</p>
							{!showLogoUploader.value && loaded.logoUrl ? (
								<div class="flex items-center gap-4">
									<img
										src={loaded.logoUrl}
										alt={t("deals.admin.edit.currentLogo")}
										width={64}
										height={64}
										class="w-16 h-16 object-contain border border-gray-200 rounded-lg p-1"
									/>
									<button
										type="button"
										class="text-sm text-blue-600 hover:text-blue-800"
										onClick$={() => {
											showLogoUploader.value = true;
										}}
									>
										{t("deals.admin.edit.replaceLogo")}
									</button>
									<input type="hidden" name="logo" value={deal.logo ?? ""} />
								</div>
							) : (
								<ImageUploader
									name="logo"
									path="public/deals/logos"
									pipeline="svg"
									triggerSignal={triggerUpload}
									onSettled$={onUploadSettled}
									aspectRatio="1/1"
								/>
							)}
						</div>

						<Input
							name="validUntil"
							label={t("deals.admin.edit.validUntilOptional")}
							type="date"
							value={validUntilDate}
						/>

						<AccessFields
							visibilities={loaded.visibilities}
							visibility={deal.visibility}
							requiredMembershipTier={deal.requiredMembershipTier}
						/>

						<div>
							<p class="text-sm font-medium text-gray-700 mb-2">
								{t("deals.admin.edit.steps")}
							</p>
							<StepsEditor initialSteps={deal.steps ?? []} />
						</div>

						{updateAction.value?.failed && (
							<Alert variant="error">
								{t("deals.admin.edit.failedToUpdateDealPlease")}
							</Alert>
						)}

						<div class="flex gap-4">
							<Button type="submit" disabled={isSubmitting.value}>
								{isSubmitting.value
									? t("deals.admin.edit.saving")
									: t("deals.admin.edit.saveChanges")}
							</Button>
						</div>
					</form>
				</FormCard>
			</div>
		);
	},
);
