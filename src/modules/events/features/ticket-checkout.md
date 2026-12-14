---
status: shipped
code:
  - src/modules/events/services/ticket-checkout.ts
  - src/modules/events/payments.ts
  - src/modules/events/requirements.ts
  - src/modules/events/services/inventory-groups.ts
  - src/modules/events/services/capacity.ts
  - src/modules/events/services/transactions.ts
  - src/modules/events/actions.ts
public: true
video: events-member-flow
tags: [events, payments, requirements]
---
# Ticket checkout

A buyer picks tickets for an event, answers a few questions, pays through [[payments]] and gets the tickets by email.

## In short
Members see who else is going, pick their tickets and say who each one is for, finding friends by name. Questions the event needs, like food preferences and photo consent, are asked once, right in the checkout. Payment runs through a secure payment page, and the tickets with their QR codes arrive by email.

```mermaid
sequenceDiagram
    actor Buyer
    participant Events
    participant Payments
    participant Stripe
    Buyer->>Events: choose tickets, answer questions
    Events->>Events: hold the places, create an unpaid order (prices from the database)
    Events->>Payments: start payment
    Payments->>Stripe: open checkout page
    Buyer->>Stripe: pay
    Stripe-->>Payments: signed confirmation
    Payments->>Events: "order paid" (in the background, retried)
    Events->>Events: issue tickets, RSVP becomes "yes"
    Events-->>Buyer: tickets by email
    Events-->>Events: sale alert to the team channel
```

## Rules
- Only events that sign up here sell tickets; for an event people apply to, only accepted applicants reach the checkout, and events that sign up on the organiser's site sell nothing ([[event-signup]]).
- Before buying, the buyer states their **food preference** and **photo consent**. The answers are private: organisers see them only in the participant list.
- **Places are held during checkout.** Starting the payment holds the order's places, checked and taken in one step, so two buyers can never both get the last place; the second is told how many are left. Held places count as taken everywhere (sold out, places left, the organiser's bar) until the order is paid, declined or expires (by default after 60 minutes; a bank transfer the buyer already sent keeps them until its money arrives or fails).
- **Free orders** (€0) take their places at once, with the same check.
- **Paid:** the held places become sold, tickets are issued (never twice), the buyer's RSVP becomes "yes", the buyer gets the tickets and the team channel gets a sale alert ([[notifications]]).
- **Not paid** (declined or expired): the order is canceled and its places are freed.
- **Late payment:** if a payment still arrives for an order that was already canceled, the order gets its places back if they are still free and the tickets are issued. If they are gone, no tickets are issued: the payment is refunded in full and the buyer gets an email saying the event filled up and the money is on its way back ([[payments]]).
- **Refunded:** tickets not yet scanned at the door are canceled and their places freed; scanned tickets stay.

## How it is stored

```mermaid
erDiagram
    EVENT ||--o{ CAPACITY_POOL : "has"
    CAPACITY_POOL ||--o{ PRODUCT : "shared by"
    EVENT ||--o{ ORDER : "receives"
    ORDER ||--o{ ORDER_LINE : "contains"
    PRODUCT ||--o{ ORDER_LINE : "bought as"
    ORDER ||--o{ TICKET : "issues"
    TICKET ||--o{ PARTICIPANT : "admits"
    ORDER ||--o| PAYMENT : "paid by"
```

- A **capacity pool** is a number of places shared by several products (e.g. "Early bird" and "Regular" both use the 100 seats). Why: see [why inventory groups](../../../../docs/event-tickets.md). On the event's Sign-up tab each group is a section with its places taken (a bar), whether it issues QR tickets and when it is on sale, and its products listed under it; groups and products are added in a dialog there. A group's name, places, QR tickets and sale start and end are changed later in its Edit dialog; never to fewer places than are already taken, and an empty sale date means no limit.
- A **ticket** is what gets scanned at the door; a group ticket admits several participants.

## Decisions
- 2026-12: a ticket group can be changed after it was created (before, its sale dates and places were fixed once set); the QR tickets box now really turns them off when unticked.
- 2026-10: tickets use the shared payment system instead of their own Stripe integration.
- 2026-12: places are held during checkout and a late payment for places that are gone is refunded automatically (#133). Before, nothing was reserved, so two buyers paying for the last places at once, or a bank transfer confirming days later, could push an event over capacity. Holding places means an abandoned checkout blocks them for up to an hour; refusing tickets beyond capacity is safer than overselling a venue. Free orders also count against capacity now (before, €0 checkouts took no places).
