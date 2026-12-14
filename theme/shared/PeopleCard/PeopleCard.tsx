import { component$, type QRL } from "@qwik.dev/core";
import { formatUserName } from "~/core/users/format";
import type { ParticipantData } from "~theme/shared/PeopleCard/participant";

/**
 * Who takes part or belongs: a row of pictures, the count and a "see all" button. Guests get
 * the count only (the loader sends them no people).
 */
export const PeopleCard = component$<{
	title: string;
	people: ParticipantData[];
	count: number;
	/** "12 people are going", "138 members": already counted and worded. */
	countLabel: string;
	emptyLabel?: string;
	seeAllLabel?: string;
	onSeeAll$?: QRL<() => void>;
	testId?: string;
}>((props) => {
	const shown = props.people.slice(0, 8);
	return (
		<section
			class="bg-bg-card border border-border p-5"
			data-testid={props.testId}
		>
			<h2 class="text-sm font-semibold uppercase tracking-wide text-text-muted mb-3">
				{props.title}
			</h2>
			{shown.length > 0 && (
				<div class="flex items-center mb-3">
					{shown.map((p, i) => {
						const name = formatUserName(p);
						const avatar = p.profilePictureSmall ? (
							<img
								src={p.profilePictureSmall}
								alt={name}
								title={name}
								width={36}
								height={36}
								class="w-9 h-9 rounded-full object-cover"
							/>
						) : (
							<span
								title={name}
								class="w-9 h-9 rounded-full bg-primary-dark text-white text-sm font-semibold flex items-center justify-center"
							>
								{name.charAt(0).toUpperCase()}
							</span>
						);
						return (
							<span
								key={p.id}
								class="rounded-full border-2 border-bg-card"
								style={{ marginLeft: i === 0 ? "0" : "-8px" }}
							>
								{p.profileUrl ? <a href={p.profileUrl}>{avatar}</a> : avatar}
							</span>
						);
					})}
				</div>
			)}
			<p class="text-text-heading font-medium">
				{props.count === 0 && props.emptyLabel
					? props.emptyLabel
					: props.countLabel}
			</p>
			{props.onSeeAll$ && shown.length > 0 && props.seeAllLabel && (
				<button
					type="button"
					onClick$={props.onSeeAll$}
					class="mt-2 text-sm font-medium text-primary hover:underline cursor-pointer"
				>
					{props.seeAllLabel}
				</button>
			)}
		</section>
	);
});
