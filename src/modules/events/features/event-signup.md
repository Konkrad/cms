---
status: shipped
code:
  - src/modules/events/applications.ts
  - src/modules/events/admin/signup-fields.tsx
  - src/modules/events/admin/signup.tsx
  - src/modules/events/admin/applications.tsx
  - src/modules/events/actions.ts
  - src/modules/events/public-checkout.ts
tags: [events]
---
# How people sign up for an event

Every event says how people sign up, in one choice: **RSVP** on this site ([[rsvp-and-check-in]]), **tickets** on this site ([[ticket-checkout]]), **by applying**, when the organisers pick who takes part, or **on the organiser's own site**. The organisers choose it when creating the event and change it on the event's Sign-up tab, where the tickets are too.

```mermaid
flowchart TD
    E[Event page] --> T{How people<br/>sign up}
    T -- RSVP --> R["Say going / maybe"]
    T -- tickets --> K["Get a ticket"]
    T -- organiser's site --> X["Link to their sign-up page<br/>(members may still say if they go)"]
    T -- by applying --> A["Answer the application form"]
    A --> D{Organisers decide<br/>event's People tab or review queue}
    D -- accept --> IN["In: signed up,<br/>or may get a ticket"]
    D -- reject --> OUT["Told by email,<br/>with an optional comment"]
```

## Rules
- **RSVP or tickets:** people say they are going (no limit on places, no ticket), or get a ticket (limited places, free or paid). An event has tickets as soon as it has a ticket group, so there is one truth for the site and the admin: picking Tickets offers the ticket groups at once, and a new event with tickets opens its Sign-up tab to add the first one. Picking RSVP on an event with ticket groups removes them, only after the organiser confirms, and is not possible once a place was sold or handed out (a team ticket counts), because those people hold tickets. **By applying** may have ticket groups too: accepted people then get a ticket, otherwise they are signed up.
- **Organiser's site:** the event is listed like any other, with a button to the organiser's sign-up page (a web address only). Nothing is sold here. Logged-in members can still say "going / maybe / not going", without the event questions (food, photos), so others see who goes.
- **By applying:** people answer the event's application form. When creating the event or on its Sign-up tab, the organiser picks a survey of the event's scope or the scopes above it ([[forms]]), or leaves the default: the organisation's application form, when it has questions. Without any form they apply with one click. A guest is asked to log in first.
- Forms are built under Forms by the scope's managers; everyone who may create an event there may build one. Added organisers without a role on the scope pick from the existing ones.
- The form can be changed later; earlier applicants' answers stay with the questions they answered.
- One application per person and event. Applications close at the deadline, or when the event starts if there is none.
- The event's **organisers** (its creator and the people added: [[event-organisers]]) accept or reject applications on the event's **People** tab (Applications), with the answers, how many are waiting, accepted and not accepted, and the places left on tickets. The managers of the event's scope or above may decide too, also in the [[review-flow]] queue. Nobody decides their own application.
- **Accepted:** without tickets, the person is signed up ("going"); with tickets, they may now get one in the checkout, and only accepted people can. Applicants who are not accepted can neither RSVP nor buy.
- **Emails:** the organisers hear about each new application; the applicant hears whether they were accepted, with the organisers' comment if they wrote one.

## How it is stored
One application per person and event with its state (waiting, accepted, not accepted); the decision itself and the answers are the review and the form answers about that application.

## Decisions
- 2026-12: RSVP and tickets are two entries of the one sign-up choice (not "here" plus a second question), but stored only as whether ticket groups exist, not as a setting of its own: a setting could say "RSVP" while tickets are on sale, and every part of the site already decides by the groups.
- 2026-11: three ways to sign up instead of new event types: the rest of an event (page, updates, organisers, statistics) stays the same (#90).
- 2026-11: "pay at the door" needs no own feature: such an event signs up here without tickets, and the description says what it costs.
- 2026-11: applications go through the site's one [[review-flow]], with the event's organisers as deciders, rather than an approve button of their own; the events module writes the emails, because the review flow's wording ("published", "submit again") does not fit.
- 2026-11: a rejection may come without a comment; the applicant then gets a friendly default text.
- 2026-11: each event picks its application form, so a workshop and a camp of the same chapter can ask different questions; the organisation's application form is only the default (since 2026-12 one for the whole organisation, see [[forms]]). Organisers build no forms on the event itself: whoever may create an event may also build forms in that scope.
- **Open:** accepting is not limited by the places left; the page only shows the number.
