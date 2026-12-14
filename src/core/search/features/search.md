---
status: shipped
code:
  - src/core/search/search.service.ts
  - src/core/search/search-index.service.ts
  - src/core/search/search-page.ts
  - src/core/search/search-suggestions.ts
  - src/core/search/useSearchSuggestions.ts
  - src/core/scheduler/core-schedules.ts
  - theme/routes/search/SearchView.tsx
  - theme/chrome/NavSearch/NavSearch.tsx
  - src/core/forms/profile-marks.ts
tags: [content, search]
---
# Search

Find people, articles and notes by their words, in one search. Kept simple so the site runs on a small server: everything lives in the site's own database, no search service and no language model. Builds on [[notes-and-articles]], [[visibility]], [[profile-fields]] and [[member-directory]].

```mermaid
flowchart LR
    A["Article or note saved,<br/>profile answered or renamed"] --> W["Word index<br/>(at once)"]
    J["Background job<br/>(every minute)"] -->|"items from before or imports,<br/>membership changes"| W
    Q["Search overlay<br/>or search page"] --> W
    W --> M["Best first,<br/>only what the viewer may see"]
```

## Rules
- The **search icon** in the main navigation opens the **search overlay** (without JavaScript: the search page). It asks "What are you looking for?" with chips: the types (People, Articles, Notes; People only for members with a tier) and, for members with a tier, **facets**: the profile keys the onboarding form gives a facet name ([[profile-fields]], e.g. Universities, Courses, Year) and Location (country).
- While typing (from 2 characters) the overlay suggests up to 4 people and 5 articles and notes, with the matching words marked, and links to all results; a type chip limits the suggestions to that type. A facet chip lists that facet's values matching what is typed (all of them before typing), with how many members have each; a value opens the people list with that filter. Pressing Enter opens the search page; Escape, the close button or a click beside it closes the overlay.
- With nothing typed the overlay shows **Recent**: the last 5 people opened from the search. They are kept only in that browser, never on the server.
- The **search page** shows everything that matches, grouped (people as a list, articles, notes, a few of each with "View all"), and **type chips** with how many results each type has; a chip shows that type alone, and the chosen one is removed with its ⊗. On the people list the member directory's filters narrow the result further, also without words; filters that are on show as chips to remove. Under a scope's address (e.g. the Berlin chapter's) it searches what that scope's listings show, and that chapter's members.
- **People** are found only by members with a membership tier, and only members with a tier are found, as in the [[member-directory]]: by their name and the profile values marked for members ([[profile-fields]]). Values marked for managers are never searchable. Guests and people without a tier see no people results and no people chip.
- **Articles and notes**: only published ones the viewer may see, by the same rules as every listing ([[visibility]]): guests find public ones; members-only ones appear only where the listing shows them. Events and pages are not searched yet.
- Every word of the query must appear; a word also matches longer words starting with it ("berl" finds "Berlin"); accents are ignored ("cafe" finds "Café"). Words in an article's title and in a person's name count more. Queries shorter than 2 characters find nothing.
- A saved article or note, a saved onboarding answer and a changed name are found at once. Whatever changed another way (items from before search existed, imports, a membership tier given or ended) is caught up by a background job within a minute ([[background-jobs]]).
- Search result pages are not indexed by search engines.

## How it is stored
Word indexes of each article's title and plain text, each note's plain text and each listed member's name and member-visible profile values, with the version each holds; whatever changed is indexed again.

## Decisions
- 2026-11: search by words with SQLite's built-in word index (#57): no extra memory, no search server, so the site keeps running on small servers.
- 2026-11: search by meaning (vectors from a language model, also across languages) was built and dropped again: the model took about 500 MB of memory on the server, too much for the small servers the site should run on. An add-on that makes the vectors inside the database (sqlite-lembed, alpha) gave meaningless results for multilingual models.
- 2026-11: finding people waits for profile fields and the member directory, so search covers profiles once they hold the right fields (profile fields first, then the directory, then one search over articles, notes and profiles).
- 2026-12: one search over articles, notes and profiles (#149), in the same database word index, with type chips and suggestions while typing; people follow the member directory's rules (only members with a tier find and are found, no opt-out).
- 2026-12: the search follows the EIT Alumni design: an overlay with "What are you looking for?" chips, recent people and removable chips on the results page. Facets are named on the onboarding form, so each site chooses its own.
- **Open:** "Companies" and "Reports" from the mockup: which content they are (employers of the jobs module? articles of a category?).
- **Open:** search events and pages too.
- **Open:** search by meaning, if a light enough model or service is found later.
