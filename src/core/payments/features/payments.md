---
status: shipped
code:
  - src/core/payments/payments.ts
  - src/core/payments/stripe-provider.ts
  - src/core/payments/handlers.ts
  - src/core/payments/receipt.ts
  - src/routes/admin/[scope]/payments/index.tsx
tags: [foundation, payments]
---
# Payments

One payment system for every feature, with Stripe Checkout as the provider. A feature says what is being bought and at what price; payments handles the rest and tells the feature when the status changes. Used by [[ticket-checkout]] (one-off payments) and [[membership-fees]] (subscriptions).

```mermaid
stateDiagram-v2
    [*] --> pending: checkout started
    pending --> paid: Stripe confirms
    pending --> failed: payment declined
    pending --> expired: not paid in time
    paid --> partly_refunded: part refunded
    partly_refunded --> partly_refunded: another part
    paid --> refunded: all refunded
    partly_refunded --> refunded: the rest refunded
```

Subscriptions: waiting for payment → active (first payment) → payment overdue (a renewal failed) → active again, or canceled.

## Rules
- **Prices always come from the database**, never from what the browser sends.
- **Only Stripe's signed confirmation counts as paid.** A buyer landing on the "thank you" page proves nothing.
- A checkout is open for a limited time (default 60 minutes; Stripe gets the same deadline). An hourly job closes abandoned ones, first at Stripe so they can no longer be paid. A checkout the buyer already finished is left alone, including bank transfers (SEPA) whose money arrives days later.
- Every status change is passed to the owning feature exactly once, in the background, retried until it succeeds ([[background-jobs]]). This also happens when the feature has since been switched off, so no paid order is lost.
- The buyer gets a receipt by email ([[notifications]]), and a refund notice for every refund (the amount, and what stays paid).
- Without Stripe configured, payments are switched off and features offer free alternatives.
- **Refunds can be partial.** A payment can be refunded in several parts until nothing is left; it is "partly refunded" until then. Each refund goes back through Stripe and is passed to the owning feature once, with what the feature said it covers (e.g. which tickets), so the feature knows what to cancel. A refund made in the Stripe dashboard counts too; the feature then only learns the amount.
- Who may refund is the feature's decision (an admin, or the buyer within a window, see [[ticket-checkout]]); payments only checks that the payment is paid and the amount is not more than what is left.
- **Everything, or everything minus the processing fee.** A refund of everything left can keep back the processing fee Stripe charged for the payment, because Stripe does not give its fee back on a refund. The fee is read from Stripe for that payment. Such a refund still counts as covering the whole purchase for the feature (all its tickets go), but the payment stays partly refunded by the fee. The refund notice tells the buyer the fee was not refunded.
- A refund Stripe refuses never counts.
- **Subscriptions** renew by themselves. The subscriber can cancel their own: it keeps running until the end of the period already paid for, then ends; until then they can undo the cancellation. A platform admin can cancel one at once.
- Platform admins see all payments, newest first and 25 to a page, filtered by Module and Status, with the amount refunded so far and when a canceled subscription ends. They can refund everything left, everything left minus the processing fee, or a part (an amount they enter), or cancel a subscription, after confirming.
- A feature can also refund one of its own paid payments by itself, e.g. tickets paid after the event filled up ([[ticket-checkout]]). It does so only while something is left to refund, so asking again changes nothing.

## How it is stored
One record per payment (what, for whom, amount, amount refunded, status) pointing to the feature's own record (e.g. the ticket order), one record per refund (amount, what it covers, who asked), plus a log of every status change so none is applied twice.

## Decisions
- One shared payment system with hooks per feature, instead of payment code in every feature.
- 2026-12: partial refunds (#124). A refund is stored before Stripe is asked, so Stripe's notice of it, which can arrive first, still carries what the feature refunded. Refunds are read from Stripe's refund events (every refund, also partial ones and those made in the dashboard), no longer from the charge.
- 2026-12: subscriptions are in scope (#125), first used for membership fees; subscribers cancel at the end of the paid period rather than at once, so nobody loses time they paid for.
- 2026-12: refunds of everything can keep back Stripe's processing fee, asked for by the organisation so that cancellations do not cost it the fee. The fee is Stripe's real fee for that payment, not a fixed amount set on the site.
- **Open:** a refund that Stripe accepts but later fails (rare, e.g. a closed card) is not taken back. A subscriber cannot change their card here; Stripe's own emails ask them to.
