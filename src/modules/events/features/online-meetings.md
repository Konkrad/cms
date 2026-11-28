---
status: shipped
code:
  - src/modules/events/public-join.ts
  - src/modules/events/services/attendance.ts
  - src/modules/events/schema/event-attendance.ts
  - src/modules/events/emails.ts
tags: [events]
---
# Online meetings

How people get into an online (or hybrid) event, and how the event knows who took part. Part of [[events]]; who counts as having come is in [[rsvp-and-check-in]].

```mermaid
sequenceDiagram
    actor P as Person who signed up
    participant CMS
    participant M as Meeting (video call)
    P->>CMS: opens their personal link
    alt more than 15 minutes before the start
        CMS-->>P: "The meeting opens at 18:45"
    else from 15 minutes before until the end
        CMS->>CMS: counts them as having taken part
        CMS-->>P: sends them on
        P->>M: joins
    else after the end
        CMS-->>P: "This event has ended"
    end
```

## Rules
- **The meeting address is never public.** It is not on the event page, in listings, in the calendar file or in emails; only organisers see it in the admin area.
- **Everyone who signed up gets a personal link:** people who said "yes" and everyone on a ticket, including companions without an account. It is shown on the event page to logged-in people who signed up, and every person's link is in the ticket email.
- **No login needed:** the link itself identifies the person, so it should not be shared.
- The link works **from 15 minutes before the start until the end**. Opening it counts that person once and sends them to the meeting. Before, it says when it opens; after, that the event is over.
- Someone who is no longer signed up (said "no", ticket gone) is not let through and is asked to sign up again.
- Only web addresses are followed as meeting addresses.

## Decisions
- 2026-11: personal links instead of one shared link: a shared link cannot tell who opened it, so it would need a login; a personal link counts the right person without one (#137).
- 2026-11: the link opens 15 minutes early, so people can test their sound before the start.
- **Open:** a reminder email with the link shortly before the event.
