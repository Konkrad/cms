---
name: admin-ui
description: Use when adding, moving or renaming an admin section or admin page (`src/routes/admin/[scope]/**`, a module's `admin/` folder or manifest `admin.sections`), touching the admin top bar, drop-down menus, breadcrumbs, scope switcher or overview (`src/core/admin/`), or when deciding where something belongs in the admin, how an admin page is laid out (header, tabs, filters) or what it is called in the admin.
---

# Admin navigation and page frame

The admin is core, not themeable. It grew per feature (15 flat tabs, three unrelated nav styles), so it now follows one set of rules, agreed with the maintainer in Dec 2026. The rules are opinionated: when a question has a sensible answer, decide it here; never add a setting for it. What the admin does is described in `src/core/admin/features/admin-area.md`; keep both in step.

## Words

- Everything below the root is a **chapter** (one word, nesting allowed); the root is the **organisation**. "Scope" is a code word only, never on screen. No kinds (region, group) in the admin UI.
- Labels are badges (never tags), posts (notes + articles, once merged), members (also the organisation's users list).
- "View site" / "View on site" = the public page. Never a "View" button that stays in the admin.

## Levels: one rule each

| Level | Rule |
|---|---|
| 1. Top bar | `Overview · Reviews │ daily sections │ More ▾ Setup ▾ System ▾`, the same order for every role. A role sees fewer entries, never renamed ones. A drop-down whose page is open names it: "Setup › Badges". The chapter switcher sits at the left end, only on a site with chapters. "View site ↗" at the right. |
| 2. Breadcrumbs | One line above every page, from the nav model: without chapters `Overview › [menu] › Section`, with chapters `Organisation › Berlin › [menu] › Section`. A menu name is plain text. On an item page the section crumb is the way back: no "← Back" links on pages. |
| 3. Page header | Title, one line of intro, actions on the right with the main button last. |
| 4. Tabs | One style, directly under the header, left-aligned. Only on item pages (header + at most 5 tabs, only when there are 2 or more jobs; Summary first, Settings last with the danger zone) and on lists that have a Statistics tab. |
| 5. Filters | Never look like tabs: a filter row above the table (search box and drop-downs). "All / Notes / Articles" is a Kind drop-down. |

## Where a section goes

Sections are placed by how often they are used (`group` in `buildAdminNav` and in a module's manifest `admin.sections`):

| Group | What | Examples |
|---|---|---|
| `daily` | Links in the bar: the work done every week | Events (10), Notes (20), Articles (30), Members (40) |
| `more` | Drop-down: content used now and then | Pages (10), Elections (20), Deals (30), Jobs (40), Forms (50) |
| `setup` | Drop-down: configuration | Badges (10), Qualifications (20), Organisation / Chapter settings (90) |
| `system` | Drop-down, organisation only | Payments, System health |

- Core uses `order` in tens; a module picks a free number.
- Overview and Reviews are always first. Reviews shows the number waiting for the viewer; there is no other approval screen (no "Pending" tabs in sections).
- Statistics has no entry: its figures go on the Overview and as Statistics tabs on what they count (Members, Events, one event). The old statistics page is reached from the Overview and named in the breadcrumbs (`nav.hidden`).
- A coordinator (reviewer only) sees only Reviews. Someone who runs one item (an event's organiser) sees no sections, only that item's pages.
- A page with no entry and no parent entry is an orphan: give it a place or make it a tab or an action of something that has one.

## Page types

- **List**: header, optional List / Statistics tabs, filter row, table; a row opens the item.
- **Item**: header (title, date/status line, actions such as View on site), tabs as in level 4.
- **Form**: a settings page or a small thing (badge, note); danger zone last.
- **Workspace**: full screen for building something (page builder, ticket scanner, form editor): a slim bar with back, title, status and the main button; no admin top bar. The page builder's three columns: blocks (left), preview in the site's theme (middle), settings of the selected block or the page (right). Tried and rejected (Dec 2026): the same three-column editor for events, articles and forms.

## Code

- `src/core/admin/nav.ts`: `buildAdminNav` (the model: `start`, `daily`, `menus`, `hidden`), `navPosition` (active entry and its menu for a path), `adminCrumbs`. Pure and unit-tested (`tests/unit/admin-nav.spec.ts`); test new placement rules there.
- `src/core/admin/AdminNav/AdminNav.tsx` renders the bar and the drop-downs (`data-testid="admin-nav"`, `admin-menu-<id>`); `Breadcrumbs`, `ScopeSwitcher` (`admin-scope`, `scope-switcher`).
- `src/routes/admin/[scope]/layout.tsx` authorizes, builds the model (`hasChapters`: the root has children, or this is a chapter) and renders the bar and breadcrumbs. Pages render levels 3–5 with the frame parts and then their content.
- Frame parts (`src/core/admin/Frame/Frame.tsx`, exported from `~/core/ui`): `PageHeader` (`title`, `intro`, buttons in `<div q:slot="actions">`, main button last; the page's only `<h1>`), `AdminTabs` (`tabs: { href, label, active }[]`), `FilterRow` (search box and drop-downs), `ViewSelect` (a "Show" drop-down that switches between the pages of one tab, so a tab can hold several lists without a second tab row). Sections inside a page use `<h2 class="text-lg font-semibold text-gray-900">`.
- Item pages with tabs: a layout over the item's routes loads the header data and renders the frame around `<Slot />`, so every tab page renders only its content. Worked example: events (`src/routes/admin/[scope]/events/[id]/layout.tsx`, `src/modules/events/admin/frame.tsx` with `EVENT_TABS`, `frame-data.ts`); `[id]/index.tsx` redirects to the Summary tab. Lists with a Statistics tab: a shared list frame component (events: `EventsListFrame` in `admin/list.tsx`, `events/statistics/index.tsx`).
- Events tabs: Summary (`review` Status, `statistics`), Setup (`edit` Details, `products` Ticket types, `photos`), People (`participation`, `applications`, `attendance` Check-in list, `who-came`, `updates`), Sales (`tickets`, `transactions` Orders, `comp-tickets` Free tickets, organisation only), Settings (`organizers` + delete). Scan tickets is a header button (`scan`).
- `tests/unit/admin-frame.spec.ts` fails when an admin page (route file, the module files it imports, or a layout above it) does not render `PageHeader`, when a page on the frame has an `<h1>` of its own, and when its `NOT_YET` list names a page that is already on the frame. Moving an area onto the frame = removing its pages from `NOT_YET`; never add one. `OWN_LAYOUT` holds full-screen workspaces (page builder).
- A module adds a section with `admin.sections: [{ path, label, group, order, scopes }]` (`add-module` skill); `tests/unit/modules.spec.ts` checks where the active modules' sections land.
- Every label goes through the catalog (`admin.nav.*`, `admin.layout.*`); the German catalog says "Ortsgruppe" for chapter.
- e2e: drop-down links are in the page but hidden until the menu is opened; click `admin-menu-<id>`'s button before asserting visibility.

## Not done yet (Dec 2026)

Events are on the frame; the pages in `NOT_YET` (`tests/unit/admin-frame.spec.ts`) still carry their own headers and some "← Back" links and move area by area. Notes and articles become one Posts list; scope kinds go away; organisers get "My events".
