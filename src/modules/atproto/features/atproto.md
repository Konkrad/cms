---
status: partial
code:
  - src/modules/atproto/module.ts
  - src/modules/atproto/sync.ts
  - src/modules/atproto/well-known.ts
tags: [atproto, module]
---
# AT Protocol publishing

Publishes the site's public articles to the AT Protocol, so people can read and follow them in apps of that network (Bluesky and others that read the standard.site format).

```mermaid
flowchart LR
    A["Public, published<br/>articles"] --> S["Every 15 minutes:<br/>compare site and account"]
    S --> P["Site account on<br/>our chosen server (PDS)"]
    P --> R(["Reading apps"])
    W["Site answers who<br/>its account is"] -.-> R
```

## Rules
- The site has one account on a server of our choice (a PDS, not necessarily Bluesky's). The server, account and an app password are settings of the installation; without them nothing is published.
- The site is published once as a publication (its name, address and a description), each public, published article as a document of it, with its title, address on the site, summary and text ([[notes-and-articles]], [[visibility]]).
- A changed article is updated; a deleted article, or one that is no longer public, is removed from the account.
- Notes are not published: the format needs a title.
- The site states its publication at a fixed address, so reading apps can check that the account really belongs to the site.

## Decisions
- 2026-12-14: publish to an external, configurable PDS with the standard.site formats (#34, Konrad).
- **Open:** notes as short posts, article images as covers, and the per-article link that lets apps verify each document.
- **Open:** moving to another account (old records are not moved).
