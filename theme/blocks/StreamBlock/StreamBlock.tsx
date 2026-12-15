import { component$ } from "@qwik.dev/core";
import { CursorPager } from "~/components/ui/CursorPager";
import type { BlockDefinition } from "~/contracts/blocks";
import { t } from "~/contracts/i18n";
import type { StreamFilter } from "~/contracts/stream";
import { useStream } from "~/core/content/builder/blocks/useStream";
import { StreamList } from "~theme/shared/StreamList/StreamList";

interface StreamBlockProps {
	limit?: number;
	show?: StreamFilter;
}

const EMPTY: Record<StreamFilter, string> = {
	all: t("theme.blocks.stream.noNewsYet"),
	notes: t("theme.blocks.stream.noNotesYet"),
	articles: t("theme.blocks.stream.noArticlesYet"),
};

export const definition: BlockDefinition = {
	name: t("theme.blocks.stream.stream"),
	componentType: "StreamBlock",
	category: "dynamic",
	icon: "📰",
	configSchema: [
		{
			name: "show",
			label: t("theme.blocks.stream.show"),
			type: "select",
			defaultValue: "all",
			options: [
				{ label: t("theme.blocks.stream.notesAndArticles"), value: "all" },
				{
					label: t("theme.blocks.stream.notesOnlyShortStream"),
					value: "notes",
				},
				{ label: t("theme.blocks.stream.articlesOnly"), value: "articles" },
			],
		},
		{
			name: "limit",
			label: t("theme.blocks.stream.itemsPerPage"),
			type: "number",
			defaultValue: 10,
		},
	],
	defaultData: {
		show: "all",
		limit: 10,
	},
};

/** The page's scope stream: notes and articles newest first, or one type (`show`). */
export default component$<StreamBlockProps>((props) => {
	const show = props.show ?? "all";
	const { items, nextCursor, prevCursor, isLoading, error, goNext, goPrev } =
		useStream(props.limit ?? 10, show);

	return (
		<div
			class={`mx-auto px-4 py-12 ${show === "articles" ? "max-w-6xl" : "max-w-2xl"}`}
			data-stream-show={show}
		>
			{isLoading.value && items.value.length === 0 ? (
				<div class="text-center py-12">
					<p class="text-text-muted">{t("theme.streamBlock.loading")}</p>
				</div>
			) : error.value ? (
				<p class="text-error text-center py-8">
					{t("theme.streamBlock.failedToLoad", { value: error.value })}
				</p>
			) : items.value.length === 0 ? (
				<p class="text-text-muted text-center py-8">{EMPTY[show]}</p>
			) : (
				<>
					<StreamList
						items={items.value}
						layout={show === "articles" ? "grid" : "feed"}
					/>

					<CursorPager
						hasPrevious={prevCursor.value !== null}
						hasNext={nextCursor.value !== null}
						isLoading={isLoading.value}
						onPrevious$={goPrev}
						onNext$={goNext}
					/>
				</>
			)}
		</div>
	);
});
