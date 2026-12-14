---
status: shipped
code:
  - src/core/content/pages.service.ts
  - src/core/content/cms-page.ts
  - src/core/content/menu-items.service.ts
  - src/core/content/menu-links.ts
  - src/core/content/builder
tags: [foundation, content]
---
# Pages and menus

The organisation has pages, built from blocks in a visual editor, and the site has two menus. Pages are made in the organisation's admin only; chapters have none of their own.

## Pages
- A page has a short address: `/about`. Only one level deep. Pages are managed in the organisation's admin; a chapter's admin has no Pages entry.
- **Draft** or **published**, and a [[visibility]]: public, members or representatives. A page someone may not open answers "not found" to them.
- Only public pages are in the sitemap.
- Built from **blocks**: title, text, image, video, embed, quote, callout, accordion, button, hero, feature, spacer, plus live blocks (latest posts, upcoming and past events, deals, scopes list, a survey form). Modules add their own blocks; a switched-off module's blocks disappear.
- A scope's home page is generated; pages are extra. Under its name and member count come the overview tiles (members, pictures, the contact person or joining) and the Join button; below them what happens there: upcoming events and the local groups below it, beside its news and updates as a feed.
- Page addresses never collide with sub-scope names. Renaming a page keeps the old address working ([[urls-and-pages]]).
- Content is cleaned on saving: unsafe HTML and script links are removed.
- Deleting a page, a block or a menu entry asks first; in the lists it sits in the row's ⋯ menu, not next to Edit.

## Menus
- The site has a **main** and a **footer** menu, managed by platform admins.
- Menu entries are references ("the Berlin scope", "the about page", "events"), so they keep working after renames. Modules add their own entries (e.g. "Events", "My tickets") while switched on.
- A link to a members-only page is shown only to people who may open it.

## Decisions
- One page builder for all scopes, so chapters can make their own pages without help (replaced 2026-12, below).
- 2026-11: pages got a visibility like posts and events, so a chapter can keep a page for its members.
- 2026-12: deleting asks first everywhere in the admin, and in lists it moved into each row's ⋯ menu, so one stray click can no longer delete anything; until then the pages list deleted a page without asking.
- 2026-12: pages are the organisation's only: a chapter's admin has no Pages entry, and the chapter's admin pages for pages answer "not found". Chapter pages were never agreed; a chapter has its generated home page. The data still allows a page under a chapter (older ones keep working at their address), so this can be reopened without a migration.
- 2026-12: the scope home page keeps its overview tiles; below them, events and local groups sit beside the news so it is clear what belongs to the community and where its news are (they were one long column, with local groups as large cards).
