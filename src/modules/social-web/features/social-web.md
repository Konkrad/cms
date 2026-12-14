---
status: shipped
code:
  - src/modules/social-web/module.ts
  - src/modules/social-web/federation.ts
  - src/modules/social-web/delivery.ts
  - src/modules/social-web/outbox.ts
  - src/core/content/public-feed.service.ts
  - src/core/content/tombstones.service.ts
tags: [social-web, module]
---
# Social web

Makes the site's public posts readable outside the site: an RSS feed and one Fediverse account for the whole site, which people on Mastodon and other servers can follow.

```mermaid
flowchart LR
    P["Public, published<br/>notes and articles"] --> RSS["RSS feed<br/>(all, notes only, articles only)"]
    P --> AP["Fediverse account<br/>@news@site"]
    T["Deleted or made<br/>non-public"] --> AP
    R(["Feed readers"]) -- fetch --> RSS
    F(["Mastodon and<br/>other servers"]) -- follow --> AP
    AP -- "new, edited and<br/>removed posts" --> F
```

## Rules
- Only what a guest can see goes out: public, published notes and articles of the whole site ([[notes-and-articles]], [[visibility]]).
- RSS: one feed with everything, or only short notes, or only articles. A note has no title in the feed.
- The site has one Fediverse account (its name is a setting; `news` unless changed). Searching for it on Mastodon finds it, and anyone can follow it: follows are accepted at once, nobody approves them.
- Followers get new posts pushed within about a minute, an edit to a post they already got as an update, and a removal (deleted or made non-public) as a deletion so their copies go away. A post they never got is not announced when removed.
- When following is first switched on, nothing old is pushed: only posts published or changed from then on.
- Posts go once to each server, not once per follower. A server that is down gets them later (retried with growing waits).
- Unfollowing, or a follower deleting their account, stops the pushes.
- The account answers no replies, likes or mentions yet; they are received and ignored.
- What it sends is signed with the account's own keys, which the site makes on first use and keeps. Other servers refuse anything unsigned, and so does the site.
- Opening the account's address in a browser leads to the site's home page.
- The account name, summary and icon are settings of the installation.

## Decisions
- 2026-10: pull-only first (#1, #7). Mastodon could not follow it.
- 2026-12: real following with Fedify, so it works from Mastodon (Konrad, #7). The account's address changed with it (it now ends in its name), which breaks the earlier poll-only clients; accepted, since nothing relied on it yet.
- **Open:** replies, likes and boosts from the Fediverse are not shown on the site.
- **Open:** no admin view of the followers yet; events and other items are not published, only notes and articles.
