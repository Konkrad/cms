---
status: shipped
code:
  - src/modules/events/admin/new.tsx
  - src/modules/events/admin/review.tsx
  - src/modules/events/review.ts
  - src/modules/events/debrief.ts
tags: [events, reviews, forms]
---
# Event proposals

There is **one way to create an event**: in the admin area of a scope. Every new event starts as a **draft**, visible only in the admin area. The organiser (whoever created it, see [[scopes-and-roles]]) submits it on the event's Overview tab, where a row of steps shows where it stands (waiting for approval, not approved, approved) and that a debrief comes after the event ([[events]]). Whether that publishes it straight away or turns it into a *proposal* waiting for approval depends only on who submits it and on its visibility ([[review-flow]]).

```mermaid
stateDiagram-v2
    [*] --> draft: created in admin
    draft --> published: submit (coordinator/admin, or not public)
    draft --> in_review: submit (representative, public event)
    in_review --> published: approved
    in_review --> draft: rejected, with a comment
    published --> [*]
```

## Rules
- Only a draft can be submitted, and only by the event's organisers (its creator and the people added as organisers). Managers of the scope who are not organisers see the draft and a line saying the organisers submit it, never the form; the same goes for the debrief.
- For a chapter event, if the organisation's **proposal form** has questions, the organiser fills it in when submitting (events of the organisation itself never answer it); the reviewer sees the answers.
- On approval, the event is published and, unless the organiser unticked "Post announcement", a short note announcing it is posted in the organiser's name.
- **Debrief:** after a chapter event (never an event of the organisation itself), the organiser is asked to fill in the organisation's debrief form, if it has questions: once by email, and once more a week later ([[notifications]]). After that it is overdue: the Events list and the "To do" list on the Overview of the chapter and of every level above it say so, and managers who are not organisers see a warning on the event (only the organisers can fill it in). The organisers have it in To do on their profile from the first request on, marked overdue after the reminder week ([[personal-home]]); a draft they still have to submit is there too. Nothing is blocked if it stays empty. Events that ended more than 30 days before this started are not asked.

```mermaid
timeline
    Event ends : debrief requested
    + 7 days : one reminder
    later : shown as overdue to admins
```

## How it is stored
The event itself carries its status, its organiser and whether to announce it. The review and the form answers are stored by core and point back to the event.

## Decisions
- 2026-12: an overdue debrief is shown to the managers in several places (the event, the Events list, the Overview's To do of the chapter and the levels above), because once only organisers could fill it in, managers no longer saw it on the event.
- 2026-12: only the event's organisers submit it and fill in the debrief; until then every manager of the scope saw both forms, so an organisation admin could answer for a chapter. Others see what the organisers still have to do and read the answers.
- 2026-12: proposal and debrief forms are for chapter events only; the organisation's own events skip both (maintainer's decision).
- 2026-10: proposals reuse the site-wide review flow and forms instead of an approval flow of their own (#88).
