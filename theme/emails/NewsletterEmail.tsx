/** @jsxImportSource react */

import {
	Button,
	Heading,
	Hr,
	Img,
	Link,
	Section,
	Text,
} from "@react-email/components";
import type {
	NewsletterBlockView,
	NewsletterEmailProps,
} from "~/contracts/emails";
import { t } from "~/contracts/i18n";
import { colors } from "~theme/tokens/tokens";
import EmailLayout from "./EmailLayout";

const buttonStyle = {
	backgroundColor: colors.primary,
	color: colors["bg-card"],
	textDecoration: "none",
	borderRadius: "6px",
	display: "inline-block",
	fontWeight: "600",
	fontSize: "16px",
	padding: "12px 24px",
};

function Block({ block }: { block: NewsletterBlockView }) {
	switch (block.type) {
		case "heading":
			return (
				<Heading
					as={block.size === "large" ? "h1" : "h2"}
					style={{
						color: colors.text,
						fontSize: block.size === "large" ? "26px" : "20px",
						margin: "8px 0 12px",
					}}
				>
					{block.text}
				</Heading>
			);
		case "text":
			return (
				<>
					{block.paragraphs.map((p, i) => (
						<Text
							// biome-ignore lint/suspicious/noArrayIndexKey: paragraphs have no id
							key={i}
							style={{
								color: colors.text,
								fontSize: "16px",
								lineHeight: "24px",
								whiteSpace: "pre-wrap",
								margin: "0 0 16px",
							}}
						>
							{p}
						</Text>
					))}
				</>
			);
		case "image": {
			const img = (
				<Img
					src={block.src}
					alt={block.alt}
					width="100%"
					style={{ maxWidth: "100%", height: "auto", borderRadius: "6px" }}
				/>
			);
			return (
				<Section style={{ margin: "0 0 16px" }}>
					{block.href ? <Link href={block.href}>{img}</Link> : img}
				</Section>
			);
		}
		case "button":
			return (
				<Section style={{ textAlign: "center", margin: "8px 0 24px" }}>
					<Button href={block.href} style={buttonStyle}>
						{block.label}
					</Button>
				</Section>
			);
		case "article":
			return (
				<Section
					style={{
						border: `1px solid ${colors.border}`,
						borderRadius: "8px",
						padding: "16px",
						margin: "0 0 16px",
					}}
				>
					{block.imageUrl && (
						<Link href={block.href}>
							<Img
								src={block.imageUrl}
								alt=""
								width="100%"
								style={{
									maxWidth: "100%",
									height: "auto",
									borderRadius: "6px",
								}}
							/>
						</Link>
					)}
					<Heading
						as="h2"
						style={{
							color: colors.text,
							fontSize: "20px",
							margin: "12px 0 8px",
						}}
					>
						<Link href={block.href} style={{ color: colors.text }}>
							{block.title}
						</Link>
					</Heading>
					<Text style={{ color: colors["text-secondary"], margin: "0 0 8px" }}>
						{block.excerpt}
					</Text>
					<Link href={block.href} style={{ color: colors.primary }}>
						{t("theme.emailNewsletter.readMore")}
					</Link>
				</Section>
			);
		case "divider":
			return <Hr style={{ borderColor: colors.border, margin: "24px 0" }} />;
		case "spacer":
			return <Section style={{ height: `${block.height}px` }} />;
	}
}

/** A newsletter issue (#40): the blocks laid out in the admin, in the site's email frame. */
export default function NewsletterEmail({
	baseUrl,
	subject,
	preheader,
	blocks,
	unsubscribeUrl,
}: NewsletterEmailProps) {
	return (
		<EmailLayout
			title={subject}
			subtitle={preheader}
			baseUrl={baseUrl}
			unsubscribeUrl={unsubscribeUrl}
			preview={preheader || undefined}
		>
			{blocks.map((block, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: blocks render in order, never reordered here
				<Block key={i} block={block} />
			))}
		</EmailLayout>
	);
}
