import { component$ } from "@qwik.dev/core";
import type { DirectoryPersonData } from "~/contracts/directory";

/** Members as cards (#148): picture, name, role and place, linking to the profile. */
export const PeopleGrid = component$<{
	people: DirectoryPersonData[];
	/** Highlighted part of each name (search), if any. */
	highlight?: string;
}>(({ people, highlight }) => (
	<ul
		class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
		data-testid="people-grid"
	>
		{people.map((p) => {
			const name = `${p.name} ${p.familyName}`.trim();
			const initials =
				`${p.name.charAt(0)}${p.familyName.charAt(0)}`.toUpperCase();
			return (
				<li key={p.id} data-person={p.id}>
					<a
						href={p.profileUrl}
						class="flex items-center gap-3 border border-border bg-surface p-3 hover:border-primary"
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
							<span class="block truncate font-medium text-text-heading">
								<Highlighted text={name} part={highlight} />
							</span>
							{p.line && (
								<span class="block truncate text-sm text-text-muted">
									{p.line}
								</span>
							)}
						</span>
					</a>
				</li>
			);
		})}
	</ul>
));

/** The text with the first occurrence of `part` (case-insensitive) in bold. */
export function Highlighted({ text, part }: { text: string; part?: string }) {
	const needle = part?.trim().toLowerCase();
	const at = needle ? text.toLowerCase().indexOf(needle) : -1;
	if (!needle || at < 0) return <>{text}</>;
	return (
		<>
			{text.slice(0, at)}
			<mark class="bg-transparent font-bold text-inherit">
				{text.slice(at, at + needle.length)}
			</mark>
			{text.slice(at + needle.length)}
		</>
	);
}
