import type { MyThing } from "~/contracts/notifications";
import { formatDate, itemUrl, reviews, t } from "~/core";
import { jobsService } from "./service";

type Card = Omit<MyThing, "action" | "update">;

/**
 * "My things" of the jobs module (manifest `userThings`): the listings the user posted, with
 * their review status and how long they run. Server-only.
 */
export async function jobThings(user: { id: string }): Promise<Card[]> {
	const jobs = await jobsService.getByUser(user.id);
	if (jobs.length === 0) return [];
	const statuses = await reviews.statusOfMany(
		jobs.map((j) => `jobs:job:${j.id}`),
	);
	const now = new Date().toISOString();
	return Promise.all(
		jobs.map(async (job): Promise<Card> => {
			const ref = `jobs:job:${job.id}`;
			const expired = job.expiresAt < now;
			const review = statuses.get(ref)?.status;
			const card: Card = {
				ref,
				kind: t("jobs.things.jobListing"),
				title: job.title,
				// The owner edits a listing that is not live yet; a live one opens its page.
				href: `/jobs/mine/${job.id}/edit`,
				date: job.expiresAt,
				when: expired ? "past" : "current",
				status: null,
				tone: "neutral",
				facts: [
					t("jobs.things.runsUntil", { date: formatDate(job.expiresAt) }),
				],
			};
			if (expired) {
				card.status = t("jobs.things.expired");
			} else if (job.status === "approved") {
				card.status = t("jobs.things.live");
				card.tone = "good";
				card.href = await itemUrl("jobs:job", job);
			} else if (review === "rejected") {
				card.status = t("jobs.things.changesRequested");
				card.tone = "bad";
			} else {
				card.status = t("jobs.things.waitingForApproval");
				card.tone = "waiting";
			}
			return card;
		}),
	);
}
