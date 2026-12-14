---
status: partial
code:
  - src/core/admin/sections.ts
  - src/core/admin/nav.ts
  - src/core/admin/AdminNav/AdminNav.tsx
  - src/core/admin/Breadcrumbs/Breadcrumbs.tsx
  - src/core/admin/Frame/Frame.tsx
  - src/core/registry/module-admin.ts
  - src/routes/admin/[scope]/layout.tsx
  - src/routes/admin/[scope]/index.tsx
  - src/core/reviews/reviews.ts
tags: [foundation, admin]
---
# Admin area

The organisation and every chapter have their own admin area. What a person sees there depends on their role on that chapter or above ([[scopes-and-roles]]). Most sites have no chapters; then the admin is one place, and the chapter parts (switcher, chapter names in the trail) do not appear.

```mermaid
flowchart TD
    who{"Role here<br/>or above?"}
    who -- "none" --> no["No access, except an organiser<br/>of an event: that event's pages"]
    who -- "coordinator" --> rev["Reviews only"]
    who -- "representative" --> man["The chapter's sections"]
    who -- "admin / moderator" --> man
    man --> s1["Overview, Reviews, events, notes, articles,<br/>members, More and Setup menus"]
    who -- "admin / moderator<br/>of the organisation" --> sys["+ badges, organisation settings<br/>and the System menu"]
```

## The top bar
One row across the top, the same order for everyone; a person sees fewer entries, never different ones.

| Place | Entries |
|---|---|
| Start | Overview, Reviews (with the number of submissions waiting for this person) |
| Daily work | Events, notes, articles, members |
| More ▾ | Pages, deals and jobs (organisation only), elections, forms |
| Setup ▾ | Badges, redirects of old addresses ([[urls-and-pages]]) and the organisation's settings (organisation), qualifications, the chapter's settings (chapter) |
| System ▾ | Payments, system health (organisation only) |

While a page from a menu is open, the menu names it ("Setup › Badges"). On a site with chapters, the bar starts with the chapter's name, a menu to the other chapters the person manages.

Above every page one line shows where it is: Overview › Setup › Badges, or with chapters Organisation › Berlin › Events. On an event's own pages, Events is the way back.

## Every page
Every page starts the same way: a title, one line saying what the page is for (on an item: its date and status), and its buttons on the right. Under it, where needed, one row of tabs and then one row of filters (search and drop-downs). An item has flat tabs, its Overview first; a tab is one page (no drop-down of sub-pages), and tabs that do not apply to the item are left out. Only full-screen editors such as the page builder look different. Creating something: whatever has written content and an edit page of its own opens a page; everything else is added in a dialog on the page where it then shows; never in a form on the page itself. Events are the first area on this frame ([[events]]); the other pages follow area by area, and a check fails when a new page leaves it out.

## Overview
The first page of every admin: what is waiting for the person (submissions to review; what the features add for the scope and the chapters below it, such as overdue event debriefs; on the organisation also notifications that could not be delivered and failing background jobs, linking to system health), the headline figures (members, new members in the last 30 days, notes and articles of the last 12 months, events, new members per month). Nothing is created from the overview: each thing is created where it belongs (see below). The full counts are on the statistics page ([[statistics]]), opened from the overview.

## Rules
- Everything shown is limited to the chapter and the chapters below it. An item from another branch answers "not found", even by direct address.
- Badges ([[badges]]), system health, payments and the users list (with membership tiers and badges, shown as Members) exist on the organisation only, for its admins.
- Modules add their sections and say where they go in the bar; a module decides whether its section exists on the organisation only or everywhere.
- A module can let people run **one item** without a role (an event's organisers, [[event-organisers]]): they reach that item's pages only, with no other section.
- The admin area always uses the built-in design; the theme does not apply.

## Decisions
- 2026-12: the organisation's and a chapter's member lists show the same columns: name, where the person lives, when they joined (the organisation: their account; a chapter: that chapter) and their last login. No email addresses in either; the organisation's list can still be searched by email.
- 2026-12: no "View site" link in the top bar and no create shortcuts on the overview (note, article, page, event); each list has its own New button.
- One admin area per chapter instead of one back office, so chapters manage themselves without seeing other chapters' data.
- 2026-12: the menu, a row of 15 tabs that grew with every module, became a top bar ordered by how often things are used: daily work as links, the rest in More, Setup and System menus. A grouped sidebar was tried first and rejected. The dashboard became the Overview, which leads with what is waiting.
- 2026-12: one word for every level below the organisation: **chapter**. A site needs no chapters; the chapter parts appear once the first one exists.
- 2026-12: statistics move to where they are counted (members, events, one event) and to the Overview; the separate statistics page has no menu entry.
- 2026-12: the page builder keeps its full-screen editor (blocks, preview in the site's design, settings); using the same editor for events, articles and forms was tried in a prototype and rejected.
- 2026-12: one page frame for every page (title, intro, buttons; tabs; filters). An event's 12 tabs became flat tabs (Overview, Details, Tickets, People, Updates, Orders when tickets are sold), and deleting moved from the events list to the event's Details, so a list row only opens the event. A first version with five tabs and a Show drop-down of sub-pages was rejected: the sub-pages were hidden and overlapped.
- 2026-12: one look across the admin: one button size, the same fields, red messages and status labels everywhere, and notes written on a page of their own (they had a form above their list). Form pages have no back button; the breadcrumbs lead back. Long lists (payments too) are paged.
- 2026-12: one rule for creating things: whatever has written content and an edit page of its own (events, notes, articles, pages, jobs, deals, elections, forms) gets a page; everything else (ticket groups and types, election positions, badges, qualification types, chapters, people) is added in a dialog on the page where it shows. No create forms inline on a page, because the same kind of thing was a page in one place, a dialog in another and a form under a list in a third.
- 2026-12: pages, deals and jobs are managed in the organisation's admin only; a chapter's admin shows none of them. Elections and forms stay in every chapter's admin (a chapter's forms serve it and the chapters below, [[forms]]). A section goes to chapters only when that was decided for it.
- **Open:** a few pages (form editor, page settings) still have their own headers; they move to the frame area by area. Notes and articles become one posts list; organisers get "My events".
