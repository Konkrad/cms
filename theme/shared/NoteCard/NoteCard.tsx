import { component$ } from "@qwik.dev/core";
import type { NoteCardData } from "~/contracts/notes";
import {
	videoEmbedsIn,
	withoutBareVideoLinks,
} from "~theme/shared/MediaEmbed/embeds";
import { MediaEmbed } from "~theme/shared/MediaEmbed/MediaEmbed";
import { Avatar } from "~theme/shared/StreamList/Avatar";
import { CardByline } from "~theme/shared/StreamList/CardByline";
import { SubjectLink } from "~theme/shared/StreamList/SubjectLink";

/**
 * One note in a feed or under the item it is about, shown whole like a status update: the
 * author's picture, the byline, what it is about, the text and a player for each video it
 * links to. `hideSubject` leaves out the "About" link on the page of that item itself.
 * `note.body` is sanitized server-side (the notes service).
 */
export const NoteCard = component$<{
	note: NoteCardData;
	hideSubject?: boolean;
}>(({ note, hideSubject }) => {
	const videos = videoEmbedsIn(note.body);
	return (
		<article
			class="flex gap-3 bg-bg-card border border-border p-4 sm:p-5"
			data-stream-type="note"
		>
			<a href={note.author.profileUrl} class="shrink-0" tabIndex={-1}>
				<Avatar
					displayName={note.author.displayName}
					avatarUrl={note.author.avatarUrl}
					size="sm"
				/>
			</a>
			<div class="flex flex-col gap-2 min-w-0 flex-1">
				<CardByline item={note} linked />
				<div
					class="prose max-w-none text-text break-words"
					dangerouslySetInnerHTML={withoutBareVideoLinks(note.body, videos)}
				/>
				{videos.map((embed) => (
					<MediaEmbed key={embed.src} embed={embed} />
				))}
				{note.subject && !hideSubject && (
					<div>
						<SubjectLink subject={note.subject} />
					</div>
				)}
			</div>
		</article>
	);
});
