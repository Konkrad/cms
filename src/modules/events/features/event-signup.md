---
status: shipped
code:
  - src/modules/events/applications.ts
  - src/modules/events/admin/signup-fields.tsx
  - src/modules/events/admin/applications.tsx
  - src/modules/events/actions.ts
  - src/modules/events/public-checkout.ts
tags: [events]
---
# How people sign up for an event

Every event says how people sign up: **here** (RSVP, or tickets once the event has some: [[rsvp-and-check-in]], [[ticket-checkout]]), **on the organiser's own site**, or **by applying**, when the organisers pick who takes part. The organisers set it on the event form.

```mermaid
flowchart TD
    E[Event page] --> T{How people<br/>sign up}
    T -- here --> R["RSVP or tickets"]
    T -- organiser's site --> X["Link to their sign-up page<br/>(members may still say if they go)"]
    T -- by applying --> A["Answer the application form"]
    A --> D{Organisers decide<br/>Applications tab or review queue}
    D -- accept --> IN["In: signed up,<br/>or may get a ticket"]
    D -- reject --> OUT["Told by email,<br/>with an optional comment"]
```

## Rules
- **Organiser's site:** the event is listed like any other, with a button to the organiser's sign-up page (a web address only). Nothing is sold here. Logged-in members can still say "going / maybe / not going", without the event questions (food, photos), so others see who goes.
- **By applying:** people answer the application form of the event's scope (the nearest scope up the tree that set one, like the proposal form: [[forms]]); without a form they apply with one click. A guest is asked to log in first.
- One application per person and event. Applications close at the deadline, or when the event starts if there is none.
- The event's **organisers** (its creator and the people added: [[event-organisers]]) accept or reject applications on the event's **Applications** tab, with the answers, how many are waiting, accepted and not accepted, and the places left on tickets. The managers of the event's scope or above may decide too, also in the [[review-flow]] queue. Nobody decides their own application.
- **Accepted:** without tickets, the person is signed up ("going"); with tickets, they may now get one in the checkout, and only accepted people can. Applicants who are not accepted can neither RSVP nor buy.
- **Emails:** the organisers hear about each new application; the applicant hears whether they were accepted, with the organisers' comment if they wrote one.

## How it is stored
One application per person and event with its state (waiting, accepted, not accepted); the decision itself and the answers are the review and the form answers about that application.

## Decisions
- 2026-11: three ways to sign up instead of new event types: the rest of an event (page, updates, organisers, statistics) stays the same (#90).
- 2026-11: "pay at the door" needs no own feature: such an event signs up here without tickets, and the description says what it costs.
- 2026-11: applications go through the site's one [[review-flow]], with the event's organisers as deciders, rather than an approve button of their own; the events module writes the emails, because the review flow's wording ("published", "submit again") does not fit.
- 2026-11: a rejection may come without a comment; the applicant then gets a friendly default text.
- **Open:** the organisers choose no form per event: the application form comes from the scope, and its managers build it under Forms. A form per event would let workshops ask different questions.
- **Open:** accepting is not limited by the places left; the tab only shows the number.
