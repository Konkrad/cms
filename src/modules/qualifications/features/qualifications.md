---
status: shipped
code:
  - src/modules/qualifications/module.ts
  - src/modules/qualifications/service.ts
  - src/modules/qualifications/pages.ts
  - src/modules/qualifications/review.ts
  - src/modules/qualifications/admin/qualifications.tsx
  - docs/qualifications.md
tags: [qualifications, module]
---
# Qualifications

A general way to verify members against a criterion (e.g. "is a student", "completed the training") and reward them: approval can raise their [[membership-tiers]] and give them a badge ([[badges]]).

```mermaid
sequenceDiagram
    actor Admin as Root manager
    actor Member
    participant CMS
    Admin->>CMS: define a qualification (tier it grants)
    Admin->>CMS: create a time-limited QR code
    Member->>CMS: scan the QR code at a desk
    CMS-->>Member: approved at once: tier raised, badge given
```

## Rules
- Managed on the root only (qualifications are site-wide, not per scope), by anyone with a managing role there: admins, moderators **and representatives** of the root.
- A member has one claim per qualification: pending, approved or rejected.
- QR codes are made from a qualification type's ⋯ menu (Create QR code), in a dialog that also shows the active ones; they expire after the chosen number of hours and can be deactivated. Scanning a valid one **approves the claim at once**, in the name of the admin who made the code: they vouched for it by handing it out.
- A pending claim is decided in the **Reviews** queue ([[review-flow]]) by the root's managers; a rejection keeps the reviewer's comment on the claim.
- Approval raises the tier if the qualification grants a higher one, never lowers it.
- The statistics pages ([[statistics]]) count who holds which qualification: the members of a scope, who came to an event. Approved only.
- **Member directory** ([[member-directory]]): managers find the holders of any qualification; members only of those marked **findable by members** (a switch per qualification, off by default). Approved only.

## Decisions
- QR codes for in-person checks (at an event or info desk) approve immediately; no second check.
- 2026-11: pending claims moved from the qualifications admin page to the site-wide [[review-flow]].
- 2026-11: a cohort (batch, graduation year) is one qualification per batch, e.g. "Graduate 2019"; the statistics group by qualification.
- 2026-12: a per-qualification "findable by members" switch, off by default: who holds a qualification was known only to managers until the directory (#148).
- 2026-11: members do not claim qualifications themselves; this is not wanted. Qualifications come from QR codes; pending claims only from demo data.
