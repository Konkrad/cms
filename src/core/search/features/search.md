---
status: shipped
code:
  - src/core/users/people-search.service.ts
  - src/core/users/people-page.ts
  - src/core/registry/people-filters.ts
  - src/routes/admin/[scope]/members/find/index.tsx
  - theme/routes/people/PeopleView.tsx
  - src/core/search/search.service.ts
  - src/core/search/search-index.service.ts
  - src/core/search/embeddings.ts
  - src/core/search/search-page.ts
  - src/core/scheduler/core-schedules.ts
  - src/env.ts
  - theme/routes/search/SearchView.tsx
tags: [content, search]
---
# Search

Find articles by what they say: by their words, and by their meaning, also across languages (a German query finds an English article about the same thing). And find people: members by name and shared qualifications, managers also by sign-up answers. Builds on [[notes-and-articles]], [[visibility]], [[qualifications]] and [[forms]].

```mermaid
flowchart LR
    A["Article saved"] --> W["Word index<br/>(at once)"]
    A --> J["Background job<br/>(every minute)"]
    J --> V["Meaning (vector)<br/>made by a local model"]
    Q["Search"] --> W
    Q --> V
    W --> M["Merged, best first,<br/>only what the viewer may see"]
    V --> M
```

## Rules
- **Search** sits in the main navigation and opens the search page of the whole site. Under a scope's address (e.g. the Berlin chapter's) it searches what that scope's listings show.
- Only **published articles the viewer may see** are found, by the same rules as every listing ([[visibility]]): guests find public articles; members-only articles appear only where the listing shows them. Notes and pages are not searched yet.
- **By words:** every word of the query must appear in the title or text; a word also matches longer words starting with it ("berl" finds "Berlin"); accents are ignored. Words in the title count more.
- **By meaning:** articles close in meaning to the query are found even without a shared word. Only close articles are shown; how close they must be is a setting of the site, as it depends on the model.
- Both lists are merged: articles high in both come first. At most 20 results; queries shorter than 2 characters find nothing.
- A saved article is **found by its words at once**; by meaning within about a minute (the background job makes its vector, [[background-jobs]]). Articles from before search existed are added by the same job.
- The meaning is made by a small multilingual model **running on the server**: no article text or query leaves the site. Without a model (setting left empty) the search uses words only.
- Search result pages are not indexed by search engines.

## Finding people
- **Find people** (in the user menu, logged-in members only): by name and by the qualifications marked searchable by members ([[qualifications]]). Results show name and picture, linking to the public profile; nothing private.
- **Find members** (on a scope's Members page in the admin area, for its managers): the members of the scope and the scopes below it, by name, by any qualification and by their **answers to the sign-up form**: a list to pick from for choice questions, text it contains for free-text ones. The answers are only matched, never shown in the results.
- Every criterion given must match. Without a criterion (or with less than 2 letters of a name) nobody is listed, so the member directory cannot be listed whole.
- Modules can add filters to both (the qualifications module adds "Qualification"); each decides what members may search by.

## How it is stored
A word index of each article's title and plain text, and per article its meaning as a list of numbers (a vector) with the model and the article version it was made from; a changed article is indexed again.

## Decisions
- 2026-11: words and meaning together (#57): word search finds names and exact terms, meaning finds the same topic in other words and in the other site language. Both live in the site's database (SQLite's built-in word index, and the sqlite-vec add-on for vectors), so no search server is needed.
- 2026-11: the model runs on the server (multilingual, English and German) rather than through an outside service: no costs per search, nothing sent to third parties. The add-on that would make vectors inside the database (sqlite-lembed, alpha) was tried and rejected: it gave meaningless results for multilingual models.
- 2026-11: vectors are made by a background job, not when saving, so saving never waits for the model and a failed model download only delays search by meaning.
- 2026-11: people search for members limited to what is meant to be known among members (name, qualifications marked searchable); sign-up answers only for the scope's managers, among their own members. No list without a criterion, so the directory cannot be harvested.
- **Open:** search notes, events and pages too.
