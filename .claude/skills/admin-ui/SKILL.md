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
| 1. Top bar | `Overview · Reviews │ daily sections │ More ▾ Setup ▾ System ▾`, the same order for every role. A role sees fewer entries, never renamed ones. A drop-down whose page is open names it: "Setup › Badges". The chapter switcher sits at the left end, only on a site with chapters. |
| 2. Breadcrumbs | One line above every page, from the nav model: without chapters `Overview › [menu] › Section`, with chapters `Organisation › Berlin › [menu] › Section`. A menu name is plain text. On an item page the section crumb is the way back: no "← Back" links on pages. |
| 3. Page header | Title, one line of intro, actions on the right with the main button last. |
| 4. Tabs | One style, directly under the header, left-aligned. Only on item pages (header + flat tabs, Overview first; each tab is one page, never a drop-down of sub-pages; leave out tabs that do not apply; the danger zone goes at the bottom of Details) and on lists that have a Statistics tab. |
| 5. Filters | Never look like tabs: a filter row above the table (search box and drop-downs). "All / Notes / Articles" is a Kind drop-down. |

## Where a section goes

Sections are placed by how often they are used (`group` in `buildAdminNav` and in a module's manifest `admin.sections`):

| Group | What | Examples |
|---|---|---|
| `daily` | Links in the bar: the work done every week | Events (10), Notes (20), Articles (30), Members (40) |
| `more` | Drop-down: content used now and then | Pages (10, organisation only), Elections (20), Deals (30, organisation only), Jobs (40, organisation only), Forms (50) |
| `setup` | Drop-down: configuration | Badges (10), Qualifications (20), Organisation / Chapter settings (90) |
| `system` | Drop-down, organisation only | Payments, System health |

- Core uses `order` in tens; a module picks a free number.
- Overview and Reviews are always first. Reviews shows the number waiting for the viewer; there is no other approval screen (no "Pending" tabs in sections).
- Statistics has no entry: its figures go on the Overview and as Statistics tabs on what they count (Members, Events, one event). The old statistics page is reached from the Overview and named in the breadcrumbs (`nav.hidden`).
- A coordinator (reviewer only) sees only Reviews. Someone who runs one item (an event's organiser) sees no sections, only that item's pages.
- A page with no entry and no parent entry is an orphan: give it a place or make it a tab or an action of something that has one.

## Page types

- **List**: header, optional List / Statistics tabs, filter row, table; a row opens the item. Built only from the shared parts, never hand-made markup:
  - Header: `PageHeader` (title, one intro line, actions in `q:slot="actions"`, main button last). "Add people"-style pickers are header actions: `PersonPicker`, a button that opens the shared Modal with the live user search (results as you type, the same search as the ticket form); the page's forms for the picked person go in its slot.
  - Dialogs: anything you fill in or confirm opens in the one `Modal` (`ConfirmButton`, `PersonPicker`, item forms); drop-downs (`RowMenu`, the scope switcher, the top bar's menus) are only lists of links and actions. Never a drop-down panel with a form in it.
  - Filter row: `FilterRow` with `SearchBar` (the address's `search`; it keeps the other filters) and `ViewSelect` drop-downs for filters kept in the address (`show`, `below`). The loader filters; no in-page filtering.
  - Table: `AdminTable` (`columns`, `empty` for the empty state, `q:slot="footer"` for `Pagination`); plain `<td>`s, the table pads them. Headed groups of rows (Team / Signed up, Roles / Members, one per election position) are `AdminTableGroup`s in the one table, never one table per group.
  - Row actions: at most one or two direct buttons, for the everyday action (Edit, Mark as came, Retry); everything else in the row's `RowMenu` (⋯, label `admin.frame.moreFor`) with `ROW_MENU_ITEM` / `ROW_MENU_DANGER` entries. Anything that deletes, removes, revokes, refunds or cancels is **always** in the ⋯ menu, never a direct button, and is a `ConfirmButton` (so it asks first). The React menu editor uses the same classes from `src/core/admin/Frame/row-menu.ts`. E2E: `openRowMenu(row)` then `confirmInDialog(page)` (`tests/fixtures.ts`).
  - Labels and states in cells: `Badge`. Buttons: `Button` (with `href` for links that look like buttons).
  - Worked examples: Members (`members/index.tsx`) and an event's People tab (`modules/events/admin/people.tsx`).
- **Item**: header (title, date/status line, actions such as View on site), tabs as in level 4.
- **Form** (new and edit pages, settings): `PageHeader`, then `FormCard` (full width, like the lists) with the fields (`Input` / `Select` / `TextArea`, each with its `label`), errors as an `Alert` at the top, and `FormActions` last (the main button, then Cancel to where the person came from); danger zone last. Which new things get such a page: see "Page or dialog". No "Back to …" button: the breadcrumbs lead back. Worked examples: new note, new election cycle.
- **Page or dialog** (creating something; decided 2026-12). Ask: does it have content you write (rich text, images) and an edit page of its own?
  - **Yes → its own page** (`…/new`, a "New …" button in the list's header, back to the list or the item after saving): events, notes, articles, CMS pages, jobs, deals, elections, forms. Notes and articles about an event are written on a page under the event (`events/<id>/updates/new?type=note|article`), because the event's organisers reach only that event's pages.
  - **No, a few fields or a person → a dialog** on the page where the new thing shows: `FormDialog` (`~/core/ui`: a button that opens the one Modal with the fields from its slot, the action's error inside it, the main button and Cancel; it closes when the action succeeds, so the new row appears in place) or `PersonPicker` for people. Examples: ticket groups and ticket types, election positions, badges, qualification types, chapters, team members, members and roles.
  - **Never inline**: no create form above or below a list, and no form shown and hidden by a toggle. Inline is only for changing one value of a row (Mark as came, the voting link).
- **One look** (`tests/unit/admin-consistency.spec.ts`): no `size` on `Button` (the admin layout sets one size), no hand-styled buttons, fields or red boxes, no back buttons, no inline create forms (`inline-create`: a create/add `<Form>` outside a `…/new` page or a dialog, or a `show…Form` toggle). Statuses are `Badge`s with translated labels. Its exceptions list (shared parts, workspaces) never grows to silence a failure.
- **Workspace**: full screen for building something (page builder, ticket scanner, form editor): a slim bar with back, title, status and the main button; no admin top bar. The page builder's three columns: blocks (left), preview in the site's theme (middle), settings of the selected block or the page (right). Tried and rejected (Dec 2026): the same three-column editor for events, articles and forms.

## Destructive actions

- Every button that removes, revokes or deletes something asks first in a dialog (our Modal, never the browser's `confirm()`): the question names what goes and from where ("Remove Anna Schmidt from Berlin?"), Cancel has the focus, the red button repeats the verb (Remove, Delete, Revoke); Escape or a click outside cancels. Use `ConfirmButton` (`~/core/ui`) with `question` and `label`: inside a `<Form>` its dialog button submits the form, elsewhere pass `onConfirm$`. A step that is not a removal but hard to take back (moving an election on) uses it with `tone="primary"`. E2E tests answer it with `confirmInDialog(page)`.
- Something that cannot be undone and takes more with it (deleting an event, a scope) goes in the danger zone at the end of the page, behind a checkbox the person ticks first.
- Adding, approving, marking as came: no question; they are easy to undo.

## Code

- `src/core/admin/nav.ts`: `buildAdminNav` (the model: `start`, `daily`, `menus`, `hidden`), `navPosition` (active entry and its menu for a path), `adminCrumbs`. Pure and unit-tested (`tests/unit/admin-nav.spec.ts`); test new placement rules there.
- `src/core/admin/AdminNav/AdminNav.tsx` renders the bar and the drop-downs (`data-testid="admin-nav"`, `admin-menu-<id>`); `Breadcrumbs`, `ScopeSwitcher` (`admin-scope`, `scope-switcher`).
- `src/routes/admin/[scope]/layout.tsx` authorizes, builds the model (`hasChapters`: the root has children, or this is a chapter) and renders the bar and breadcrumbs. Pages render levels 3–5 with the frame parts and then their content.
- Frame parts (`src/core/admin/Frame/Frame.tsx`, exported from `~/core/ui`): `PageHeader` (`title`, `intro`, buttons in `<div q:slot="actions">`, main button last; the page's only `<h1>`), `AdminTabs` (`tabs: { href, label, active }[]`), `FilterRow` (search box and drop-downs), `ViewSelect` (a filter drop-down that changes the list in place, e.g. Reviews by kind; never to switch between pages). Sections inside a page use `<h2 class="text-lg font-semibold text-gray-900">`.
- Item pages with tabs: a layout over the item's routes loads the header data and renders the frame around `<Slot />`, so every tab page renders only its content. Worked example: events (`src/routes/admin/[scope]/events/[id]/layout.tsx`, `src/modules/events/admin/frame.tsx` with `EVENT_TABS`, `frame-data.ts`); `[id]/index.tsx` redirects to the Overview tab. Lists with a Statistics tab: a shared list frame component (events: `EventsListFrame` in `admin/list.tsx`, `events/statistics/index.tsx`).
- Events tabs (one route each, composing the module's components): `overview` (what needs you, then statistics), `details` (one form in `FormSection`s: Content, When and where, Visibility; then delete), `signup` (how people sign up, then the ticket groups as sections with their products as table rows; none when people sign up on the organiser's site), `people` (applications when the event takes them, then one table: a Team group (creator, organisers, volunteers, speakers, crew) above everyone signed up, row actions in a ⋯ menu, Add to team search with role and optional team ticket, check-in; opens `scan`), `updates`, `photos` (only once the event has started), `orders` (only when the event sells tickets). Tabs that do not apply are left out.
- `tests/unit/admin-frame.spec.ts` fails when an admin page (route file, the module files it imports, or a layout above it) does not render `PageHeader`, when a page on the frame has an `<h1>` of its own, and when its `NOT_YET` list names a page that is already on the frame. Moving an area onto the frame = removing its pages from `NOT_YET`; never add one. `OWN_LAYOUT` holds full-screen workspaces (page builder).
- A module adds a section with `admin.sections: [{ path, label, group, order, scopes }]` (`add-module` skill); `tests/unit/modules.spec.ts` checks where the active modules' sections land.
- Every label goes through the catalog (`admin.nav.*`, `admin.layout.*`); the German catalog says "Ortsgruppe" for chapter.
- e2e: drop-down links are in the page but hidden until the menu is opened; click `admin-menu-<id>`'s button before asserting visibility.

## Not done yet (Dec 2026)

Events are on the frame; the pages in `NOT_YET` (`tests/unit/admin-frame.spec.ts`) still carry their own headers and some "← Back" links and move area by area. Notes and articles become one Posts list; scope kinds go away; organisers get "My events".
