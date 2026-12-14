---
status: shipped
code:
  - src/core/content/notes.service.ts
  - src/core/content/articles.service.ts
  - src/core/content/content-items.ts
  - src/core/content/stream.service.ts
  - src/core/content/content-review.ts
  - src/core/content/tombstones.service.ts
  - src/core/admin/ContentForms/NoteForm.tsx
tags: [foundation, content]
---
# Notes and articles

The two kinds of posts. Both belong to a scope, have a [[visibility]] and go through [[review-flow]] when public.

| | Note | Article |
|---|---|---|
| Length | Short: up to 1000 characters | Long |
| Title | none | required |
| Formatting | bold, italic, links | full rich text |
| Image | none | optional featured image |

## Rules
- Written in a scope's admin area by people with a role there.
- A note or article can be **about** something, e.g. an event: it then appears as an update on that event's page.
- Listings (news, a scope's home page, archives, updates about an event) mix both kinds, newest first, filtered by [[visibility]]. They read as a feed, one post under the other with the author's picture; a list of articles only shows them as cards side by side.
- In a listing, a post that is about something shows a small "About: …" link to it (left out on that item's own page).
- A link in a note to a video (YouTube, Vimeo or a video file) is shown as a player under the text. A YouTube or Vimeo player loads only when the visitor presses play, so nothing is fetched from those sites before.
- Every post has one address under its scope ([[urls-and-pages]]). Where a post belongs is the scope it is written in; what it is about (an event, a job…) is the optional **About** field.
- The text editor has no search for internal links. A link pasted into the text that points to this site is stored as a reference on saving, so it survives renames.
- Text is cleaned on saving: only safe formatting and links are kept.
- Published articles can be found with the site search, by their words ([[search]]); notes not yet.
- Public posts also appear in the site's feeds ([[social-web]]). When a public post is deleted or made non-public, a deletion marker is kept so followers' copies can be removed.

```mermaid
stateDiagram-v2
    [*] --> unpublished: saved (public, by a representative)
    [*] --> published: saved (otherwise)
    unpublished --> published: approved
    unpublished --> unpublished: rejected, edited, resubmitted
```

## Decisions
- 2026-10: two core types replace the old "posts" (#35, #121): short notes for quick updates, articles for long form. They are core, not a module, because events, reviews and the feeds all build on them.
- Updates about an event are ordinary notes and articles pointing to it (#118), not a separate kind of content.
- 2026-12: listings became a feed instead of a grid of equal cards: notes are status updates, often a video link (the marketing tool publishes them too), and a grid made short notes and long articles look alike. Video links play in place, loaded on click for privacy.
- 2026-12: the "Link the selected text to…" search above the text editor (notes, articles, job descriptions) was removed: where a post belongs and what it is about are chosen by where it is written and the About field, and a pasted link to this site already becomes a reference.
