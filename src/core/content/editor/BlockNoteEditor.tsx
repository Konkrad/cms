import { component$, type QRL } from "@qwik.dev/core";
import { qwikify$ } from "@qwik.dev/react";
import React, { Suspense } from "react";
import { t } from "~/core/i18n";

// Lazy load the React component to avoid SSR import issues
const LazyBlockNoteEditorReact = React.lazy(
	() => import("./BlockNoteEditorReact"),
);

const ReactLoader = (props: any) => {
	return React.createElement(
		Suspense,
		{
			fallback: React.createElement(
				"div",
				{ style: { padding: "2rem", textAlign: "center" } },
				t("admin.editor.loading"),
			),
		},
		React.createElement(LazyBlockNoteEditorReact, props),
	);
};

const QwikBlockNoteEditor = qwikify$(ReactLoader, {
	eagerness: "visible",
	clientOnly: true,
});

interface BlockNoteEditorProps {
	editorState: string | null;
	content?: string;
	onChange$: QRL<(content: string, editorState: string) => void>;
	uploadUrl?: string;
	textOnly?: boolean;
	/** Notes: text with inline formatting and links only (no headings, lists or media). */
	inline?: boolean;
	/** Placeholder of the empty editor (inline mode). */
	placeholder?: string;
}

export const BlockNoteEditor = component$<BlockNoteEditorProps>(
	({
		editorState,
		content,
		onChange$,
		uploadUrl,
		textOnly,
		inline,
		placeholder,
	}) => {
		return (
			<div class="blocknote-editor-container">
				<QwikBlockNoteEditor
					editorState={editorState || ""}
					content={content || ""}
					onChange$={onChange$}
					uploadUrl={uploadUrl}
					textOnly={textOnly}
					inline={inline}
					placeholder={placeholder}
				/>
			</div>
		);
	},
);

export default BlockNoteEditor;
