---
status: shipped
code:
  - src/modules/events/module.ts
  - src/modules/events/pages.ts
tags: [events, overview]
---
# Events

The events module lets every scope ([[scopes-and-roles]]) organise events: in person, online or both, free or paid, open to everyone or members only ([[visibility]]). People sign up here, on the organiser's own site, or by applying ([[event-signup]]). It is optional: an installation can switch it off ([[application-structure]]).

## An event's life

```mermaid
flowchart LR
    A["Create<br/>(admin, draft)"] --> B["Set up tickets<br/>(optional)"]
    B --> C["Submit"]
    C --> D["Published"]
    D --> E["People RSVP, buy tickets,<br/>or apply"]
    E --> F["Check-in<br/>at the door"]
    F --> G["Afterwards:<br/>photos, badges,<br/>debrief"]
```

| Step | What happens | Details |
|---|---|---|
| Create & publish | Created as a draft in a scope's admin area; published directly or after approval. | [[event-proposals]] |
| Tickets | Optional. Places come in capacity pools, shared by ticket types with a price, a per-person limit and how many people one ticket covers. | [[ticket-checkout]] |
| Sign-up | Here (RSVP or tickets), on the organiser's own site (a link), or by applying: the organisers accept or reject on the Applications tab. | [[event-signup]] |
| RSVP | "Going / maybe / not going", no payment, no capacity. Buying a ticket sets "going" automatically. Before ticket sales open, a "maybe" puts people on the waitlist, who are emailed when sales open. | [[rsvp-and-check-in]] |
| Buy | Questions (food, photo consent), attendee names, then payment. A €0 ticket goes through the same steps and is issued at once. | [[ticket-checkout]] |
| Free tickets by hand | Admins can issue a free ticket to someone's email address, e.g. for guests or press. | [[rsvp-and-check-in]] |
| Check-in | Each ticket is a QR code under "My tickets"; scanned at the door with a phone, once only. Online, everyone joins with a personal link; organisers can also mark who came by hand. | [[rsvp-and-check-in]], [[online-meetings]] |
| Updates | Notes and articles about the event appear on its page. | [[notes-and-articles]] |
| Afterwards | Photos visible only to people who came; participation badges awarded daily; the organiser is asked for a debrief. | [[rsvp-and-check-in]], [[badges]], [[event-proposals]] |

## Where events show up
- **Public:** the Events page of each scope (its own and its parents' events, plus public events from scopes below: [[visibility]]), the event's own page, page-builder blocks, the scope's home page, the sitemap (public events only), a calendar file in the ticket email (never the online meeting address: [[online-meetings]]).
- **Personal:** "My tickets" in the user menu, and the food preference / photo consent settings in the profile.
- **Admin:** the Events section in every scope's admin area, including the root. The list has a Statistics tab. Each event has five tabs: **Summary** (status and review, statistics: [[statistics]]), **Setup** (details, ticket types, photos), **People** (participants, applications, check-in list, who came, updates), **Sales** (tickets, orders, free tickets) and **Settings** (organisers, deleting the event); a tab with several lists picks one with a Show drop-down. Scanning tickets is a button in the event's header. The Statistics page of a scope adds an events section too ([[admin-area]]).

## Rules that hold everywhere
- Every event belongs to one scope and has one address under it ([[urls-and-pages]]).
- Anyone with a managing role on the event's scope or above may edit it; so may its organisers, for that event only ([[event-organisers]]).
- The food and photo answers are private; organisers see them only in the participant list.
- Messages (ticket email, sale alert, debrief, "ticket sales are open" to the waitlist) go through [[notifications]].

## Also see
The step-by-step guide for admins with screenshots: [event and ticketing flow](../../../../docs/event-ticketing-flow.md).
