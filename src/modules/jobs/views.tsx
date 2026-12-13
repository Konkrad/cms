import { component$ } from "@qwik.dev/core";
import type {
	EditMyJobData,
	JobDetailData,
	MyJobsData,
	NewJobData,
} from "~/contracts/jobs";
import type { PageViews } from "~/core";
import { t } from "~/core/ui";
import { JobDetailView } from "~theme/routes/jobs/JobDetailView";
import { JobFormView } from "~theme/routes/jobs/JobFormView";
import { JobsListView } from "~theme/routes/jobs/JobsListView";
import { MyJobsView } from "~theme/routes/jobs/MyJobsView";
import { useDeleteMyJob, useSubmitJob, useUpdateMyJob } from "./actions";

const MyJobsPage = component$<{ data: MyJobsData }>(({ data }) => {
	const deleteAction = useDeleteMyJob();
	return <MyJobsView data={data} deleteAction={deleteAction} />;
});

const NewJobPage = component$<{ data: NewJobData }>(({ data }) => {
	const submitAction = useSubmitJob();
	return (
		<JobFormView
			mode="new"
			backHref="/jobs"
			backLabel={t("jobs.views.backToJobBoard")}
			heading={t("jobs.views.postAJob")}
			initial={data.form.initial}
			maxDateStr={data.form.maxDate}
			cancelHref="/jobs"
			submitLabel={t("jobs.views.submitForReview")}
			submittingLabel={t("jobs.views.submitting")}
			action={submitAction}
		/>
	);
});

const EditMyJobPage = component$<{ data: EditMyJobData }>(({ data }) => {
	const updateAction = useUpdateMyJob();
	return (
		<JobFormView
			mode="edit"
			backHref="/jobs/mine"
			backLabel={t("jobs.views.backToMySubmissions")}
			heading={t("jobs.views.editJobPosting")}
			initial={data.form.initial}
			maxDateStr={data.form.maxDate}
			cancelHref="/jobs/mine"
			submitLabel={t("jobs.views.saveChanges")}
			submittingLabel={t("jobs.views.saving")}
			action={updateAction}
		/>
	);
});

export const jobsViews: PageViews = {
	"jobs.list": { view: JobsListView },
	"jobs.new": { view: NewJobPage },
	"jobs.mine": { view: MyJobsPage },
	"jobs.mine.edit": { view: EditMyJobPage },
	"jobs.detail": {
		view: JobDetailView,
		head: (data) => ({ title: (data as JobDetailData).job.title }),
	},
};
