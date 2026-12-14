---
status: shipped
code:
  - src/core/directory/directory.service.ts
  - src/core/directory/directory-page.ts
  - src/core/directory/directory-query.ts
  - src/routes/admin/[scope]/directory/index.tsx
  - src/modules/qualifications/module.ts
  - src/modules/qualifications/service.ts
  - theme/routes/directory/DirectoryView.tsx
tags: [foundation, accounts]
---
# Member directory

Members find each other by what their profiles say, where they live and their name, like a printed alumni directory. People who run a chapter find their members the same way in the admin, with more filters. Builds on [[profile-fields]] and [[membership-tiers]].

```mermaid
flowchart LR
    V[("Profile values<br/>marked for members")] --> F["Filters:<br/>programme, university, year…"]
    L["Country, city"] --> F
    Q["Qualifications<br/>findable by members"] --> F
    F --> R["Members with a tier<br/>who match all"]
```

## Rules
- The directory is for **members with a membership tier** (associated or full). It is in their user menu; anyone else who opens it reads that it is for members.
- **Only members with a tier are listed**, on the site and in the admin alike. Accounts without a tier, or whose membership has ended ([[membership-tiers]]), never appear, whatever they answered.
- **No opt-out:** every member with a tier is listed; what others see of them is decided by the marks on the onboarding form ([[profile-fields]]).
- Filters: one per key of the profiles, with the values members may see and how many members have each; country and city; part of a name (two letters at least); and the features' filters, e.g. **Qualification** ([[qualifications]]), with only the qualifications admins marked as findable by members.
- A member matches when they have any of the picked values of a filter, and every filter picked.
- **Nobody is listed without a filter or a name**, and results come 24 at a time, so the directory cannot be copied wholesale.
- A result shows the picture, name and a short line with their role and place ("Local Rep Stockholm · Stockholm, Sweden"), and leads to the profile. Never a value the viewer may not see.
- Under a chapter's address the directory lists that chapter's members (and its chapters').
- The site's [[search]] finds the same people by their name and member-visible values, and its people list offers these filters.
- **Managers' version** in the admin (More › Member directory): the members with a tier of the chapter and below (the organisation: everyone), also by values marked for managers and by every qualification.

## Decisions
- 2026-12: the directory is for members with a tier and lists only them; accounts without a tier neither search nor appear (#148).
- 2026-12: no opt-out: every member with a tier is listed; what is shown is limited by the marks on the onboarding form.
- 2026-12: filters come from the profile values marked on the onboarding form, not from the sign-up answers directly (repeated question titles, no stable keys made a first version awkward).
- 2026-12: features add filters to the directory, as they add breakdowns to the statistics; qualifications have a per-type "findable by members" switch, since only managers knew who holds one before.
