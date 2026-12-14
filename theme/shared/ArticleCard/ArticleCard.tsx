import { component$ } from "@qwik.dev/core";
import type { ArticleCardData } from "~/contracts/articles";
import { t } from "~/contracts/i18n";
import { Avatar } from "~theme/shared/StreamList/Avatar";
import { CardByline } from "~theme/shared/StreamList/CardByline";
import { SubjectLink } from "~theme/shared/StreamList/SubjectLink";

/**
 * One article in a listing, linking to the article. `layout="card"` (grids of articles):
 * image on top, byline, title, excerpt. `layout="row"` (a feed among notes): the same parts
 * beside a small image, with the author's picture like a note.
 */
export const ArticleCard = component$<{
	article: ArticleCardData;
	layout?: "card" | "row";
	hideSubject?: boolean;
}>(({ article, layout = "card", hideSubject }) => {
	const subject = !hideSubject && article.subject;
	if (layout === "row") {
		return (
			<article
				class="group relative flex gap-3 bg-bg-card border border-border p-4 sm:p-5 hover:border-border-strong transition-colors"
				data-stream-type="article"
			>
				<Avatar
					displayName={article.author.displayName}
					avatarUrl={article.author.avatarUrl}
					size="sm"
				/>
				<div class="flex flex-col gap-1 min-w-0 flex-1">
					<CardByline item={article} />
					<h3 class="font-semibold text-lg text-text-heading group-hover:text-primary transition-colors leading-snug">
						{/* The title link covers the whole card (after::absolute). */}
						<a href={article.url} class="after:absolute after:inset-0">
							{article.title}
						</a>
					</h3>
					{article.excerpt && (
						<p class="text-sm text-text-secondary line-clamp-3">
							{article.excerpt}
						</p>
					)}
					<span class="text-sm font-medium text-primary pt-1">
						{t("theme.articleCard.readMore")}
					</span>
					{subject && (
						<div class="relative z-10 pt-1">
							<SubjectLink subject={subject} />
						</div>
					)}
				</div>
				{article.imageUrl && (
					<img
						src={article.imageUrl}
						alt=""
						width={160}
						height={120}
						class="hidden sm:block w-40 h-28 object-cover shrink-0 self-start"
					/>
				)}
			</article>
		);
	}
	return (
		<a
			href={article.url}
			class="group flex flex-col bg-bg-card border border-border overflow-hidden hover:border-border-strong transition-colors"
			data-stream-type="article"
		>
			{article.imageUrl && (
				<div class="aspect-video overflow-hidden shrink-0">
					<img
						src={article.imageUrl}
						alt={article.title}
						width={640}
						height={360}
						class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
					/>
				</div>
			)}
			<div class="flex flex-col flex-1 p-4 gap-1">
				<CardByline item={article} />
				<h3 class="font-semibold text-text-heading group-hover:text-primary transition-colors leading-snug line-clamp-2">
					{article.title}
				</h3>
				{article.excerpt && (
					<p class="text-sm text-text-secondary mt-1 line-clamp-3">
						{article.excerpt}
					</p>
				)}
				<span class="text-sm font-medium text-primary mt-auto pt-3">
					{t("theme.articleCard.readMore")}
				</span>
			</div>
		</a>
	);
});
