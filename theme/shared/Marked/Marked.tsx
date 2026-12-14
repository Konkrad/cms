import type { TextSegment } from "~/contracts/search";

/** Highlighted text from the search: the matching words in bold. */
export function Marked({ segments }: { segments: TextSegment[] }) {
	return (
		<>
			{segments.map((s, i) =>
				s.match ? (
					<mark key={i} class="rounded-sm bg-primary/15 text-inherit">
						{s.text}
					</mark>
				) : (
					s.text
				),
			)}
		</>
	);
}
