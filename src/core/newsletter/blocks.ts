import type { BlockDefinition } from "~/core/content/schema/shared";
import { t } from "~/core/i18n";

/**
 * The blocks a newsletter issue is laid out with (#40). Emails cannot use the page blocks
 * (mail apps ignore most CSS and run no scripts), so these are their own small set; the
 * builder edits them with the page builder's sidebar and properties panel, and
 * `render.ts` turns them into the theme's email (`~theme/emails/NewsletterEmail`).
 */
export const NEWSLETTER_IMAGE_PREFIX = "public/page-blocks/newsletter";

export function newsletterBlockDefinitions(): BlockDefinition[] {
	return [
		{
			name: t("admin.newsletter.blocks.heading"),
			componentType: "NewsletterHeading",
			category: "content",
			icon: "🔤",
			configSchema: [
				{
					name: "text",
					label: t("admin.newsletter.blocks.headingText"),
					type: "text",
					required: true,
				},
				{
					name: "size",
					label: t("admin.newsletter.blocks.headingSize"),
					type: "select",
					options: [
						{ label: t("admin.newsletter.blocks.sizeLarge"), value: "large" },
						{
							label: t("admin.newsletter.blocks.sizeMedium"),
							value: "medium",
						},
					],
				},
			],
			defaultData: {
				text: t("admin.newsletter.blocks.headingDefault"),
				size: "large",
			},
		},
		{
			name: t("admin.newsletter.blocks.text"),
			componentType: "NewsletterText",
			category: "content",
			icon: "📝",
			configSchema: [
				{
					name: "text",
					label: t("admin.newsletter.blocks.textText"),
					type: "textarea",
					placeholder: t("admin.newsletter.blocks.textHint"),
				},
			],
			defaultData: { text: t("admin.newsletter.blocks.textDefault") },
		},
		{
			name: t("admin.newsletter.blocks.image"),
			componentType: "NewsletterImage",
			category: "content",
			icon: "🖼️",
			configSchema: [
				{
					name: "src",
					label: t("admin.newsletter.blocks.image"),
					type: "image-upload",
					uploadPath: NEWSLETTER_IMAGE_PREFIX,
					pipeline: "standard",
					aspectRatio: "16/9",
				},
				{
					name: "alt",
					label: t("admin.newsletter.blocks.imageAlt"),
					type: "text",
				},
				{
					name: "href",
					label: t("admin.newsletter.blocks.imageLink"),
					type: "link",
				},
			],
			defaultData: { src: "", alt: "", href: "" },
		},
		{
			name: t("admin.newsletter.blocks.button"),
			componentType: "NewsletterButton",
			category: "content",
			icon: "🔘",
			configSchema: [
				{
					name: "label",
					label: t("admin.newsletter.blocks.buttonLabel"),
					type: "text",
					required: true,
				},
				{
					name: "href",
					label: t("admin.newsletter.blocks.buttonLink"),
					type: "link",
					required: true,
				},
			],
			defaultData: {
				label: t("admin.newsletter.blocks.buttonDefault"),
				href: "",
			},
		},
		{
			name: t("admin.newsletter.blocks.article"),
			componentType: "NewsletterArticle",
			category: "dynamic",
			icon: "📰",
			configSchema: [
				{
					name: "link",
					label: t("admin.newsletter.blocks.articlePick"),
					type: "link",
					required: true,
				},
			],
			defaultData: { link: "" },
		},
		{
			name: t("admin.newsletter.blocks.divider"),
			componentType: "NewsletterDivider",
			category: "content",
			icon: "➖",
			configSchema: [],
			defaultData: {},
		},
		{
			name: t("admin.newsletter.blocks.spacer"),
			componentType: "NewsletterSpacer",
			category: "content",
			icon: "↕️",
			configSchema: [
				{
					name: "height",
					label: t("admin.newsletter.blocks.spacerHeight"),
					type: "number",
				},
			],
			defaultData: { height: 24 },
		},
	];
}

export const NEWSLETTER_BLOCK_TYPES: ReadonlySet<string> = new Set([
	"NewsletterHeading",
	"NewsletterText",
	"NewsletterImage",
	"NewsletterButton",
	"NewsletterArticle",
	"NewsletterDivider",
	"NewsletterSpacer",
]);
