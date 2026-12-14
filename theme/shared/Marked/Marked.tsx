import type { TextSegment } from "~/contracts/search";

/** Highlighted text from the search: the matching words in bold. */
export function Marked({ segments }: { segments: TextSegment[] }) {
	return (
		<>
			{segments.map((s, i) =>
				s.match ? (
					<mark key={i} class="bg-transparent font-bold text-inherit">
						{s.text}
					</mark>
				) : (
					s.text
				),
			)}
		</>
	);
}
