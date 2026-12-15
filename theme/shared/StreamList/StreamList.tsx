import { component$ } from "@qwik.dev/core";
import type { StreamItemData } from "~/contracts/stream";
import { ArticleCard } from "~theme/shared/ArticleCard/ArticleCard";
import { NoteCard } from "~theme/shared/NoteCard/NoteCard";

/**
 * One stream item in a feed: a note (`NoteCard`) or an article (`ArticleCard` as a row), by
 * its `type`. `hideSubject` on the page of the item they are about.
 */
export const StreamCard = component$<{
	item: StreamItemData;
	hideSubject?: boolean;
}>(({ item, hideSubject }) =>
	item.type === "note" ? (
		<NoteCard note={item} hideSubject={hideSubject} />
	) : (
		<ArticleCard article={item} layout="row" hideSubject={hideSubject} />
	),
);

/**
 * The items of one listing, newest first. `feed` (default): one column, read top to bottom
 * like a timeline, for notes and mixed listings. `grid`: article cards side by side, for
 * listings of articles only.
 */
export const StreamList = component$<{
	items: StreamItemData[];
	layout?: "feed" | "grid";
	hideSubject?: boolean;
}>(({ items, layout = "feed", hideSubject }) =>
	layout === "grid" ? (
		<div
			class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-start"
			data-stream-layout="grid"
		>
			{items.map((item) =>
				item.type === "article" ? (
					<ArticleCard key={`article:${item.id}`} article={item} />
				) : (
					<NoteCard key={`note:${item.id}`} note={item} />
				),
			)}
		</div>
	) : (
		<div class="flex flex-col gap-4" data-stream-layout="feed">
			{items.map((item) => (
				<StreamCard
					key={`${item.type}:${item.id}`}
					item={item}
					hideSubject={hideSubject}
				/>
			))}
		</div>
	),
);
