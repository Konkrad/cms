---
status: shipped
code:
  - src/core/search/search.service.ts
  - src/core/search/search-index.service.ts
  - src/core/search/search-page.ts
  - src/core/scheduler/core-schedules.ts
  - theme/routes/search/SearchView.tsx
tags: [content, search]
---
# Search

Find articles by their words. Kept simple so the site runs on a small server: everything lives in the site's own database, no search service and no language model. Builds on [[notes-and-articles]] and [[visibility]].

```mermaid
flowchart LR
    A["Article saved"] --> W["Word index<br/>(at once)"]
    J["Background job<br/>(every minute)"] -->|"articles from<br/>before or imports"| W
    Q["Search"] --> W
    W --> M["Best first,<br/>only what the viewer may see"]
```

## Rules
- **Search** sits in the main navigation and opens the search page of the whole site. Under a scope's address (e.g. the Berlin chapter's) it searches what that scope's listings show.
- Only **published articles the viewer may see** are found, by the same rules as every listing ([[visibility]]): guests find public articles; members-only articles appear only where the listing shows them. Notes and pages are not searched yet.
- Every word of the query must appear in the title or text; a word also matches longer words starting with it ("berl" finds "Berlin"); accents are ignored ("cafe" finds "Café"). Words in the title count more. At most 20 results; queries shorter than 2 characters find nothing.
- A saved article is found at once. Articles written another way (from before search existed, imports) are added by a background job within a minute ([[background-jobs]]).
- Search result pages are not indexed by search engines.

## How it is stored
A word index of each article's title and plain text, with the version of the article it holds; a changed article is indexed again.

## Decisions
- 2026-11: search by words with SQLite's built-in word index (#57): no extra memory, no search server, so the site keeps running on small servers.
- 2026-11: search by meaning (vectors from a language model, also across languages) was built and dropped again: the model took about 500 MB of memory on the server, too much for the small servers the site should run on. An add-on that makes the vectors inside the database (sqlite-lembed, alpha) gave meaningless results for multilingual models.
- 2026-11: finding people waits for profile fields and the member directory, so search covers profiles once they hold the right fields (profile fields first, then the directory, then one search over articles, notes and profiles).
- **Open:** one search over articles, notes and profiles, with a type filter and suggestions while typing.
- **Open:** search events and pages too.
- **Open:** search by meaning, if a light enough model or service is found later.
