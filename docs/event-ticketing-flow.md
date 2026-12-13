# Event & ticketing flow

An end-to-end walkthrough of how an event goes from being created to a
member scanning in at the door — written for admins and community
representatives, not developers.

(If you're a developer modifying the checkout logic or the ticketing data
model itself, see [Event CTA Flow](./event-flow.md) and [Ticket Sales
Reasoning](./event-tickets.md) instead — this doc intentionally stays at
the "how do I use this" level.)

## 1. Creating an event

An admin or community representative fills in the basics: title,
description, start and end date, whether it's in person, online, or both,
the address or a link, and whether it should be visible platform-wide or
only within one community.

![Create event form](./images/admin-event-create.png)

## 2. Setting up tickets

Pricing and how many spots are available are configured separately, on the
event's Sign-up tab, using two ideas:

- A **ticket group** is a pool of spots — a name, a maximum capacity, an
  optional window of dates during which it can be purchased, and a switch
  for whether it needs a scannable ticket at all (turn this off for an
  optional add-on that doesn't require checking in at the door).
- A **ticket type** lives inside a ticket group and is the actual thing a
  member buys: its name, price, how many a single member can buy, and how
  many people one purchase covers (e.g. a "Couple's Ticket" covers 2
  people).

![Ticket groups and types](./images/admin-event-inventory-products.png)

A free (€0) ticket type works exactly the same way as a paid one — it still
goes through checkout and still produces a real, scannable ticket. This is
different from a simple RSVP (see next section).

## 3. RSVP vs. buying a ticket

These are two separate things:

- **RSVP** is a simple "going / maybe / not going" toggle, with no
  connection to payment or capacity — it's what shows on an event page when
  there's nothing to buy.
- **Buying a ticket** always goes through the checkout flow below and
  counts against the event's capacity, whether or not it's free. Buying a
  ticket automatically marks the buyer as "going," so members don't need to
  do both separately.

## 4. What a member sees at checkout — three steps

**Before the tickets — a couple of quick questions.** The first time a member
buys a ticket or registers for an event, they are asked their dietary
preference and whether they consent to being photographed. The answers are
kept, so they are not asked again; organisers see them in the event's
**Participation** list.

**Step 1 — choose tickets.** Remaining availability is shown live for each
ticket type.

![Checkout step 1](./images/checkout-1-select-products.png)

**Step 2 — who's attending.** For each ticket, the buyer enters a name and
email per attendee it covers. The buyer is always automatically included as
the first attendee.

![Checkout step 2](./images/checkout-2-participants.png)

**Step 3 — payment.** An order summary, then payment. If the total is €0, the
ticket is issued immediately with no payment step needed.

![Checkout step 3](./images/checkout-3-payment.png)

For a paid order, "Complete Payment" takes the member to the payment
provider's checkout page. Ticket creation is confirmed by the payment provider
after the charge goes through — so there can be a brief moment between
paying and the ticket actually appearing ("Payment processing" on the page
they return to). Besides the ticket email they get a payment receipt. If a
member says they paid but don't see a ticket after a minute or two, check the
payment under **Payments** in the site admin, and failed handlers under
**Notifications**. A checkout that is not paid within an hour expires.

## 5. Tickets, QR codes, and checking people in

Members can see all their tickets, grouped by event, under "My Tickets" on
their own profile — each one shows as a QR code.

At the door, an admin or community representative opens **Scan tickets** on
the event's People tab and uses a phone or tablet camera to scan each attendee's QR code,
which checks them in and prevents the same ticket being used twice. The
People tab shows everyone signed up and who came.

## 6. Team tickets

Volunteers, speakers and crew get their tickets through the team: on the
People tab, **Add to team** finds a member, gives them a role and, if picked,
a free ticket of one ticket type. A team ticket uses one of that type's places
like a sale, and is refused when none are left. Taking someone off the team
gives an unused team ticket back. People without an account cannot be added
yet.
