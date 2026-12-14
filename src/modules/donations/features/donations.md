---
status: shipped
code:
  - src/core/payments/donations.ts
  - src/modules/donations/module.ts
  - src/modules/donations/pages.ts
  - src/modules/donations/actions.ts
  - src/modules/events/services/ticket-checkout.ts
tags: [donations, module, payments]
---
# Donations

People can support the organisation with money of their own choosing: as a donation on top of a ticket order, or on the donation page. Both go through [[payments]].

## Rules
- **At ticket checkout** a paid order asks for a donation, set to the suggested amount (5 € unless the operator changes it) and changeable down to 0. It goes into the same payment as the tickets, as its own "Donation" line on the provider's page and the receipt; it is not part of the ticket order, so ticket income and the event's cost report leave it out ([[ticket-checkout]], [[events]]). Free orders are not asked. The operator can switch the question off by setting the suggestion to 0.
- **The donation page** (`/donate`, a module that can be switched off) lets a logged-in person pick one of a few amounts or type their own, then pay on the provider's page. Logging in is needed so the receipt reaches them. Without online payments the page says donations are not possible.
- A donation is between 0.01 and 10,000 in one payment. The amount is the giver's choice, so it is the one value taken from the browser; it is checked for range on the server.
- Platform admins find donations in the payments list (filter "With a donation"), with the total of paid donations; a payment with tickets and a donation shows how much of it was the donation. A refund refunds the whole payment, donation included.

## Decisions
- 2026-12: donations are a marked line of a payment, not a table of their own, so a ticket order and its donation are one checkout and one receipt (#72).
- **Open:** donations without an account, donations on free orders, and recurring donations (waits for subscriptions, #125).
