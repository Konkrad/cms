---
status: shipped
code:
  - src/core/badges/badges.service.ts
  - src/core/badges/schema
  - src/routes/admin/[scope]/badges/index.tsx
  - src/modules/events/services/badge-rules.ts
  - src/modules/events/badge-rules.config.ts
tags: [foundation, accounts]
---
# Badges

Labels on a person's public profile: "Board member", "Active member", "Graduate 2019". A badge only shows something; what it stands for lives in its source.

## Where badges come from

| Source | Given by | Taken away |
|---|---|---|
| By hand | Platform admins, from the badges they define in the **Badges** section, in the users list | By an admin in the users list |
| Qualification | Automatically when a qualification claim is approved ([[qualifications]]) | Not in the admin; it follows the qualification |
| Rule | Automatically, once a day and on each RSVP, from the events a person took part in ([[events]]) | Not in the admin; it follows the rule |

## Rules
- Badges are public: they appear on the person's profile.
- Only platform admins define badges and give them by hand. They cannot give a qualification or participation badge by hand, so such a badge always means the qualification was approved or the person really took part.
- Only badges given by hand can be taken away in the users list.
- A person has each badge at most once.

## Decisions
- One badge system for all sources, so a profile shows everything in one place.
- 2026-11: winning an election does not give a board badge automatically; this is not wanted ([[elections]]), admins add it by hand.
- 2026-12: "tags" renamed to badges everywhere, and the badge category (board, qualification, participation, custom) dropped: it only coloured the admin list, and letting admins pick "qualification" for a hand-made badge made it look verified when it was not. What counts is where a badge came from.
- **Open:** when a qualification is revoked or a rule no longer holds, the badge stays.
