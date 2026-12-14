import { component$ } from "@qwik.dev/core";
import type { DirectoryPersonData } from "~/contracts/directory";
import { Highlighted } from "~theme/shared/PeopleGrid/PeopleGrid";

/** Members as a list (search results, #149): picture, name, role and place, divided by lines. */
export const PeopleList = component$<{
	people: DirectoryPersonData[];
	/** Highlighted part of each name (search), if any. */
	highlight?: string;
}>(({ people, highlight }) => (
	<ul class="divide-y divide-border" data-testid="people-list">
		{people.map((p) => {
			const name = `${p.name} ${p.familyName}`.trim();
			const initials =
				`${p.name.charAt(0)}${p.familyName.charAt(0)}`.toUpperCase();
			return (
				<li key={p.id} data-person={p.id}>
					<a
						href={p.profileUrl}
						class="flex items-center gap-4 py-3 hover:text-primary"
					>
						{p.pictureUrl ? (
							<img
								src={p.pictureUrl}
								alt=""
								width={48}
								height={48}
								class="h-12 w-12 shrink-0 rounded-full object-cover"
							/>
						) : (
							<span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-border font-semibold text-text-muted">
								{initials}
							</span>
						)}
						<span class="min-w-0">
							<span class="block truncate font-semibold text-text-heading">
								<Highlighted text={name} part={highlight} />
							</span>
							{p.line && (
								<span class="block truncate text-text-muted">{p.line}</span>
							)}
						</span>
					</a>
				</li>
			);
		})}
	</ul>
));
