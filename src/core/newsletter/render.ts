import { render } from "@react-email/render";
import * as React from "react";
import type { NewsletterBlockView } from "~/contracts/emails";
import { articlesService } from "~/core/content/articles.service";
import { textExcerpt } from "~/core/content/content-items";
import type { BlockData } from "~/core/content/schema/shared";
import { publicImageUrlFromKey } from "~/core/media/images";
import { parseRef } from "~/core/refs/refs";
import { itemUrl, resolveRefs } from "~/core/registry/refs";
import { env } from "~/env";
import NewsletterEmail from "~theme/emails/NewsletterEmail";

/** Site paths become full URLs: the email is read outside the site. */
function absolute(url: string | null | undefined): string | null {
	if (!url) return null;
	if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
	if (url.startsWith("/")) return new URL(url, env.APP_URL).toString();
	return null;
}

const str = (value: unknown): string =>
	typeof value === "string" ? value.trim() : "";

/**
 * The email's blocks: references resolved to full URLs, articles looked up (only public,
 * published ones; others are left out, like a block whose link no longer resolves).
 */
export async function newsletterBlockViews(
	blocks: readonly BlockData[],
): Promise<NewsletterBlockView[]> {
	const ordered = [...blocks].sort((a, b) => a.order - b.order);
	const refs = ordered.flatMap((b) =>
		["href", "link"]
			.map((f) => str(b.data?.[f]))
			.filter((v) => v.startsWith("ref:")),
	);
	const resolved = refs.length ? await resolveRefs(refs) : new Map();
	const link = (value: unknown): string | null => {
		const v = str(value);
		return absolute(v.startsWith("ref:") ? resolved.get(v) : v);
	};

	const articleIds = ordered.flatMap((b) => {
		if (b.componentType !== "NewsletterArticle") return [];
		const ref = parseRef(str(b.data?.link));
		return ref?.kind === "item" &&
			ref.module === "core" &&
			ref.type === "article"
			? [ref.id]
			: [];
	});
	const articles = new Map(
		(await articlesService.byIds(articleIds))
			.filter((a) => a.visibility === "public" && a.publishedAt)
			.map((a) => [a.id, a]),
	);

	const views: NewsletterBlockView[] = [];
	for (const block of ordered) {
		const d = block.data ?? {};
		switch (block.componentType) {
			case "NewsletterHeading": {
				const text = str(d.text);
				if (text)
					views.push({
						type: "heading",
						text,
						size: d.size === "medium" ? "medium" : "large",
					});
				break;
			}
			case "NewsletterText": {
				const paragraphs = str(d.text)
					.split(/\n\s*\n/)
					.map((p) => p.trim())
					.filter(Boolean);
				if (paragraphs.length) views.push({ type: "text", paragraphs });
				break;
			}
			case "NewsletterImage": {
				const src = absolute(publicImageUrlFromKey(str(d.src)));
				if (src)
					views.push({
						type: "image",
						src,
						alt: str(d.alt),
						href: link(d.href),
					});
				break;
			}
			case "NewsletterButton": {
				const href = link(d.href);
				const label = str(d.label);
				if (href && label) views.push({ type: "button", label, href });
				break;
			}
			case "NewsletterArticle": {
				const ref = parseRef(str(d.link));
				const article = ref?.kind === "item" ? articles.get(ref.id) : undefined;
				if (!article) break;
				views.push({
					type: "article",
					title: article.title,
					excerpt: textExcerpt(article.body, 220),
					imageUrl: absolute(publicImageUrlFromKey(article.featuredImage)),
					href: absolute(await itemUrl("core:article", article)) ?? env.APP_URL,
				});
				break;
			}
			case "NewsletterDivider":
				views.push({ type: "divider" });
				break;
			case "NewsletterSpacer": {
				const height = Math.min(Math.max(Number(d.height) || 0, 0), 120);
				if (height) views.push({ type: "spacer", height });
				break;
			}
		}
	}
	return views;
}

/** The issue's email as HTML and plain text. */
export async function renderNewsletter(
	issue: { subject: string; preheader: string; content: readonly BlockData[] },
	unsubscribeUrl: string | null,
): Promise<{ html: string; text: string }> {
	const element = React.createElement(NewsletterEmail, {
		baseUrl: env.APP_URL,
		subject: issue.subject,
		preheader: issue.preheader,
		blocks: await newsletterBlockViews(issue.content),
		unsubscribeUrl,
	});
	const [html, text] = await Promise.all([
		render(element),
		render(element, { plainText: true }),
	]);
	return { html, text };
}
