---
status: shipped
code:
  - src/routes/plugin@scope.ts
  - src/routes/[...path]/index.tsx
  - src/core/refs
  - src/core/router/redirects.service.ts
  - src/core/router/manual-redirects.service.ts
  - src/routes/admin/[scope]/redirects/index.tsx
tags: [architecture, urls]
---
# Addresses and pages

Every item has exactly one address, and it shows the scope it belongs to ([[scopes-and-roles]]): `/germany/berlin/events/summer-party`.

## How an address is answered

```mermaid
flowchart TD
    req["/germany/berlin/events/summer-party"] --> hand{Old address<br/>entered by an admin?}
    hand -- yes --> r301
    hand -- no --> old{Old address<br/>that moved?}
    old -- yes --> r301["Permanent redirect<br/>to the new address"]
    old -- no --> split["Split: scope /germany/berlin<br/>+ rest /events/summer-party"]
    split --> find{"Which page<br/>matches the rest?"}
    find -- "a module page" --> mod["Events: the event page"]
    find -- "nothing left" --> home["Berlin's home page"]
    find -- "a page slug" --> cms["Berlin's own page"]
    mod --> check{"Viewer may see it?"}
    check -- no --> nf["Not found"]
    check -- yes --> canon{"Is this the<br/>item's own address?"}
    canon -- no --> r301b["Redirect to it<br/>(e.g. reached via Germany)"]
    canon -- yes --> render["Page rendered<br/>with the theme"]
```

Who may see what: [[visibility]].

## Rules
- **One address per item**, under the scope that owns it. Reaching it any other way redirects there.
- **Moving or renaming** a scope or a page records the old address, which keeps redirecting.
- **Old addresses of the previous website** are entered or imported by organisation admins (Setup › Redirects), one old address to one new one. They match exactly, never as a prefix; an old address with a query (`?p=12`) matches only that query, one without matches any. The new address may be anything on this site (stored as a reference, so it follows renames) or an outside link. An import is a list of "old, new" lines and is saved only when every line is correct.
- Such a redirect can't take over an address the site uses (a chapter, a page, an item, the login and other built-in pages), and creating a page or chapter at an old address ends its redirect.
- **Links are stored as references, not addresses.** A menu entry, a link in an article or in an email points to "event 42" or "the Berlin scope"; the current address is filled in when the page is shown. Renames never break links.
- Page slugs and scope names never collide, so `/germany/berlin/about` is always unambiguous. Names the site uses itself (e.g. notes, articles, search, and every module's pages) cannot be taken by a scope.
- The admin area lives at `/admin/<scope>` (e.g. `/admin/germany.berlin`) and shows what the viewer's role on that scope allows.

## Decisions
- 2026-12: redirects for the content migration are entered by hand or imported, not crawled; they match exactly so one old page never sends a whole section somewhere (#76). **Open:** no hit counter yet, so unused redirects can't be spotted.
- 2026-10: addresses follow the scope tree; links are stored as references and resolved on display, so a moved chapter breaks nothing (#121).
