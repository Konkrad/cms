---
status: shipped
code:
  - src/core/notifications/updates.ts
  - src/core/notifications/notify.ts
  - src/core/notifications/user-updates.service.ts
  - src/core/registry/todos.ts
  - src/modules/events/todos.ts
  - src/routes/profile/index.tsx
  - src/routes/profile/updates/[id]/index.tsx
  - src/routes/layout.tsx
tags: [foundation, notifications]
---
# To do and Updates

One place for everything that is someone's own: the top of their profile shows what waits for them (**To do**) and what happened to their things (**Updates**), and the user menu shows how many of these are open. Below come their tickets, events and other sections the features add ([[events]], [[elections]]). Builds on [[notifications]].

```mermaid
flowchart LR
    N["A notification<br/>to a person"] --> E["Email"]
    N --> U[("Their updates")]
    F["Features: what waits<br/>for this person"] --> T["To do"]
    U --> P["Profile:<br/>To do and Updates"]
    T --> P
    P --> M["Count on the<br/>user menu"]
```

## Rules
- **To do** is worked out fresh on every page, never stored, so a done task disappears on its own:
  - submissions the person can decide, one line per review queue they reach (the highest chapter, country or the organisation where they review), linking to it ([[review-flow]]);
  - for the events they organise: a draft to submit, applications to decide, and the debrief to fill in once it was asked for, marked **Overdue** after the reminder week ([[event-proposals]]).
- **Updates** are copies of the notifications sent to the person (approvals and rejections, decisions on applications, debrief requests and filled-in debriefs, tickets, receipts, ticket sales opening, review requests). Every notification meant for people has one; messages to the team channel have none.
- An update is kept even when the person turned that email off: turning off is about email, not about the site.
- An update's text and link are written when it is shown, so they follow the item (renamed, moved); updates about something that no longer exists are left out.
- Opening an update marks it read and leads to where it is about now; "Mark all as read" clears the rest. Only the person sees their own updates.
- The count on the user menu (and next to "My profile") is the open to-dos plus the unread updates.
- The profile shows the newest 20 updates.

## How it is stored
One row per update: whose it is, which notification, the notification's data and when it was read. To-dos are not stored.

## Decisions
- 2026-12: a personal home on the profile instead of a separate inbox: tickets and own events were already there, so the person finds everything that is theirs in one place. To do is computed rather than stored, so it is never out of date; updates are stored, because they record what happened.
- 2026-12: every notification to a person also becomes an update, decided once in the notification system, so features get it by declaring one short line instead of building their own list.
- **Open:** older updates are never deleted, and only the newest 20 are shown (no "show more" yet).
- **Open:** other features can add to To do (job listings about to expire, open elections) but none do yet.
