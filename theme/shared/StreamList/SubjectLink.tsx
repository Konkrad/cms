import { component$ } from "@qwik.dev/core";
import { t } from "~/contracts/i18n";
import type { ContentSubject } from "~/contracts/stream";

/** "About: <event>": the item a note or an article is about, as a small link. */
export const SubjectLink = component$<{ subject: ContentSubject }>(
	({ subject }) => (
		<a
			href={subject.url}
			class="inline-flex items-center gap-1.5 max-w-full text-xs font-medium text-text-secondary bg-bg-muted hover:bg-border px-2 py-1 transition-colors"
			data-testid="stream-subject"
		>
			<svg
				aria-hidden="true"
				viewBox="0 0 24 24"
				class="w-3.5 h-3.5 shrink-0"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
			>
				<path d="M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
			</svg>
			<span class="truncate">
				{t("theme.streamCard.about", { title: subject.title })}
			</span>
		</a>
	),
);
