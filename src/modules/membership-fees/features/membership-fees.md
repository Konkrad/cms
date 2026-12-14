---
status: shipped
code:
  - src/modules/membership-fees/module.ts
  - src/modules/membership-fees/payments.ts
  - src/modules/membership-fees/actions.ts
  - src/modules/membership-fees/pages.ts
  - src/modules/membership-fees/settings.ts
tags: [membership-fees, payments]
---
# Membership fees

People become members by paying a recurring fee (monthly or yearly). While they pay, they hold a membership tier ([[membership-tiers]]); the subscription runs through [[payments]].

```mermaid
stateDiagram-v2
    [*] --> waiting: joins, goes to Stripe
    waiting --> active: first payment
    waiting --> abandoned: not paid in time
    active --> overdue: a renewal failed
    overdue --> active: paid after all
    active --> ended: canceled, at the end of the paid period
    overdue --> ended: Stripe gives up
```

## Rules
- The site sets the fee, how often it is charged and which tier it pays for. Without a fee the module offers nothing (its page does not exist).
- The membership page shows the fee. A logged-in person who does not hold the tier yet joins there and pays on Stripe's page; someone who holds it already (set by an admin or a qualification) has nothing to pay.
- **The first payment** makes the subscription active and raises the person's tier, never lowers it.
- **A failed renewal** marks it overdue and tells the person by email; Stripe tries again and the membership keeps running meanwhile.
- **Cancel:** the member cancels on the membership page after confirming. It runs until the end of the period they paid for, then ends; until then they can keep it after all. A platform admin can cancel it at once in the payments list.
- **When it ends** (canceled, or Stripe gave up charging), a tier the fee raised goes back to what it was before, unless someone changed it meanwhile or a newer subscription runs. The person is told by email.
- The subscription shows as a card on the person's home, with its status.
- Receipts for the first payment and every renewal come from [[payments]].

## Decisions
- 2026-12: recurring payments are in scope (#125); membership fees are the first use. The fee is a site setting, not something admins edit, because it changes rarely and Stripe bills existing members at the price they joined with anyway.
- **Open:** changing the fee for existing members, several fees (per tier or chapter), a list of paying members for admins, and changing the card here (Stripe's emails cover it).
