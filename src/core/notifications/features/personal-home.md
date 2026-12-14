---
status: shipped
code:
  - src/core/registry/things.ts
  - src/core/registry/todos.ts
  - src/core/registry/profile-frame.ts
  - src/core/notifications/updates.ts
  - src/core/notifications/notify.ts
  - src/core/content/community-news.ts
  - src/modules/events/things.ts
  - src/modules/events/todos.ts
  - src/modules/jobs/things.ts
  - src/routes/profile/index.tsx
  - src/routes/profile/settings/index.tsx
  - src/routes/profile/updates/[id]/index.tsx
  - src/routes/layout.tsx
tags: [foundation, notifications]
---
# Personal home and settings

Everything that is someone's own in one place. Their **personal home** lists their things as cards, with what waits for them, what happened to them, and news from their communities. Their **settings** hold everything they edit. Their **profile page** is separate: it is what other members see of them. Builds on [[notifications]].

```mermaid
flowchart LR
    M["Features:<br/>the person's things"] --> C["Cards"]
    T["What waits<br/>for them"] --> C
    N["Notifications<br/>to them"] --> U[("Their updates")]
    U --> C
    C --> H["Personal home"]
    U --> H
    S["Community news"] --> H
    H --> K["Count on the<br/>user menu"]
```

## Rules
- The person's own pages share one frame, with a tab each: **My home**, the features' personal pages (**My tickets**) and **Settings**, plus a link to see their profile page as members see it. Nothing on these pages is shown to anyone else.
- **My home** has one card per thing that is theirs:
  - an event they organise, said yes to, hold tickets for or applied to;
  - a job listing they posted.
  Each card shows what it is, its date, its status ("Draft", "Waiting for approval", "Published", "Ended", "You're in"…), their part ("You organise it", "2 tickets") and the latest update about it.
- What waits for them sits on the card it is about, highlighted, and is marked **Overdue** after its deadline:
  - a draft to submit;
  - applications to decide;
  - a debrief to fill in once it was asked for, overdue after the reminder week ([[event-proposals]]).
- Submissions they can decide show as cards of their own, one per review queue they reach ([[review-flow]]); so do updates about nothing on a card, such as a receipt.
- Order: what needs action (overdue first), then current things soonest first, then past things newest first. Filters: All, Needs action, Current, Past, each with its count. 20 cards per page.
- What waits for them is worked out fresh on every page, never stored, so a done task disappears by itself.
- **Updates** are copies of the notifications sent to the person (approvals and rejections, decisions on applications, debrief requests and filled-in debriefs, tickets, receipts, ticket sales opening, review requests). Every notification meant for people has one; messages to the team channel have none.
- An update is kept even when the person turned that email off: turning off is about email, not about the site.
- An update's text and link are written when it is shown, so they follow the item; updates about something that no longer exists are left out. Opening one marks it read and leads to where it is about now; "Mark all as read" clears the rest.
- The home's side column shows the newest 8 updates and the newest 8 notes and articles of the communities they belong to, as each community's own page lists them for them, labelled with the community.
- **Settings** has two parts:
  - **Your profile:** picture, name and location, edited in place, and the profile fields from their onboarding answers, changed with **Change answers** ([[profile-fields]]). Members of the communities see picture, name and location on the person's profile page; guests never do.
  - **Only visible to you:** email, birth period and gender, submitted forms, the features' settings (food preference, photo consent) and which notifications they get.
- The count on the user menu (and next to "My home") is what waits for them plus their unread updates.

## How it is stored
One row per update: whose it is, which notification, the notification's data and when it was read. Cards and to-dos are not stored.

## Decisions
- 2026-12: a personal home instead of a separate inbox: tickets and own events were already on the profile, so the person finds everything that is theirs in one place.
- 2026-12: one list of cards, one per thing, instead of separate blocks for to-dos, updates and each feature: what waits and what happened is shown on the thing it is about.
- 2026-12: the profile page (what members see) is separate from the person's own pages, and it is not called "public": only members see it. Editing moved to the settings.
- 2026-12: every notification to a person also becomes an update, decided once in the notification system, so features get it by declaring one short line.
- **Open:** older updates are never deleted; the side column shows only the newest 8.
- **Open:** qualification claims, election applications and submitted articles are not cards yet (election history still shows as its own section on the home).
