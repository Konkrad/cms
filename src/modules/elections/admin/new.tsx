import { component$ } from "@qwik.dev/core";
import { Form } from "@qwik.dev/router";
import {
	Alert,
	Button,
	FormActions,
	FormCard,
	Input,
	PageHeader,
	Select,
	TextArea,
	t,
} from "~/core/ui";
import { useCreateCycle } from "./actions";
import type { AdminNewElectionData } from "./data";

export const AdminNewElection = component$<{ data: AdminNewElectionData }>(
	({ data }) => {
		const createAction = useCreateCycle();

		const errors = createAction.value?.fieldErrors as
			| Record<string, string | string[] | undefined>
			| undefined;
		const fieldError = (name: string) => {
			const e = errors?.[name];
			return Array.isArray(e) ? e[0] : e;
		};

		return (
			<div>
				<PageHeader title={t("elections.admin.new.newElectionCycle")} />

				<FormCard>
					<Form action={createAction} class="space-y-5">
						{createAction.value?.failed && !errors && (
							<Alert variant="error">
								{t("elections.admin.new.somethingWentWrong")}
							</Alert>
						)}
						<Input
							name="title"
							label={t("elections.admin.new.title")}
							required
							placeholder={t("elections.admin.new.eGBoardElections2026")}
							error={fieldError("title")}
						/>
						<Input
							type="number"
							name="year"
							label={t("elections.admin.new.year")}
							required
							value={new Date().getFullYear()}
							error={fieldError("year")}
						/>
						<TextArea
							name="description"
							label={t("elections.admin.new.descriptionOptional")}
							rows={3}
						/>
						<Select
							name="requiredMembershipTier"
							label={t("elections.admin.new.requiredMembershipTier")}
						>
							<option value="">
								{t("elections.admin.new.noneAnyAuthenticatedUser")}
							</option>
							<option value="associated">
								{t("elections.admin.new.associatedMember")}
							</option>
							<option value="full">
								{t("elections.admin.new.fullMember")}
							</option>
						</Select>
						<FormActions cancelHref={`${data.adminBase}/elections`}>
							<Button type="submit">
								{t("elections.admin.new.createCycle")}
							</Button>
						</FormActions>
					</Form>
				</FormCard>
			</div>
		);
	},
);
