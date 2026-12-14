---
status: shipped
code:
  - src/core/memberships/memberships.service.ts
  - src/core/memberships/schema.ts
  - src/routes/admin/[scope]/users/index.tsx
  - src/core/users/admin-users.service.ts
  - src/core/statistics/statistics.service.ts
tags: [foundation, accounts]
---
# Membership tiers

A person's formal membership of the organisation: **none**, **associated** or **full**. This is different from joining a chapter ([[scopes-and-roles]]), which anyone can do.

```mermaid
flowchart LR
    none["No tier"] --> assoc["Associated"] --> full["Full"]
    qual(["Approved qualification"]) -. "raises, never lowers" .-> assoc
    qual -.-> full
    admin(["Platform admin"]) -- "sets any tier" --> full
```

## Rules
- Platform admins set or remove a person's tier in the users list, from the person's ⋯ menu; removing asks first.
- A tier can have an **end date**, which admins see and set in the same menu (empty = no end). From that day on the membership counts as none everywhere: it unlocks nothing and is left out of the statistics. The admin list still shows it, marked as ended. Changing the tier keeps the end date.
- An approved qualification can raise the tier automatically, never lower it ([[qualifications]]). A running membership keeps its end date; an ended one is replaced by one without an end date.
- "Full" includes everything "associated" allows.
- What a tier unlocks today: standing in elections that require a tier ([[elections]]), the steps of deals that require one ([[deals]]), seeing profile values marked for members ([[profile-fields]]), and the member directory and finding people in the search, where only members with a tier are listed ([[member-directory]], [[search]]).

## Decisions
- 2026-12: an ended membership counts as none (#134). Before, the end date was stored but nothing read it.
- **Open:** no reminder is sent before a membership ends.
