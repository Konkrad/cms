---
status: shipped
code:
  - src/core/forms/profile-marks.ts
  - src/core/forms/profile-values.service.ts
  - src/core/forms/schema/profile-values.ts
  - src/core/forms/purposes.ts
  - src/core/scheduler/core-schedules.ts
  - src/routes/users/[userId]/index.tsx
  - src/routes/profile/settings/index.tsx
  - src/routes/profile/answers/index.tsx
  - theme/shared/ProfileFields/ProfileFields.tsx
tags: [foundation, forms, accounts]
---
# Profile fields

What a profile says about a person beyond name, picture and place: their marked answers to the onboarding form (programme, university, year…). Forms stay the only source; marks on the questions say which answers may be shown and searched, and by whom. The member directory and search read the same values. Builds on [[forms]] and [[membership-tiers]].

```mermaid
flowchart LR
    O["Onboarding answers<br/>(sign-up, changed later)"] --> V[("Profile values<br/>(a cache)")]
    J["Background job"] -->|"marks changed,<br/>imports"| V
    V --> P["Profile page"]
    V --> D["Directory, search"]
```

## Rules
- Only forms used for the **onboarding** feed profiles, the current one and older ones. Surveys, anonymous answers and forms about an item (event proposals, applications, debriefs) never do; marks on them do nothing, and the form admin says so.
- A question is marked with a **key** (what the value means, the same across forms: several questions may share one, e.g. seven "Programme" questions that depend on the faculty) and **who may see it**: **members** (people with a membership tier, associated or full) or **managers** (the default when only a key is set: private unless said otherwise). Unmarked answers are never on the profile.
- A key marked for members can also get a short **facet name** ("Universities", "Courses", "Year"): members then pick it in the [[search]] to browse its values.
- Marks are written into the form's JSON; the simple form builder does not offer them, and a form with marks is always edited as JSON so they are not lost.
- Answers inside groups and repeating groups count; a repeating group gives several values for one key (two exchange universities).
- Values show with the form's own labels (the choice's text), free text as typed.
- Per person and key, their **most recent answers that have the key** count. Older ones stay stored but are not shown.
- **Who sees what** on a profile: members with a tier see values marked for members; people who manage a community the person belongs to (or the whole organisation) also see those marked for managers; the person sees all of their own. Accounts without a tier see only name, picture, place and communities.
- **No opt-out:** a person cannot hide values marked for members; what members see is decided by the marks on the form.
- People change their answers from their settings (**Change answers**), the same step as at sign-up. The onboarding form has no page of its own.
- On their own settings, "Submitted forms" leaves out the answers already shown as profile fields.

## How it is stored
One row per marked value: the person, key, value, label, who may see it, and the answers it came from with their date. It is a cache: written when answers are saved, rebuilt by a background job when a form's marks change or answers were written another way, and it can be deleted and rebuilt from the stored answers at any time.

## Decisions
- 2026-12: forms stay the only source of what we know about a person; marks plus a cached value table instead of profile columns, so complex conditional questions keep working and nothing is stored twice (#147).
- 2026-12: which forms feed profiles is decided by their purpose (onboarding for now), not by guessing which forms are about the person; more profile purposes (e.g. a career update) can be added later.
- 2026-12: "members" means members with a membership tier (associated or full), here, in the directory and in search.
- 2026-12: no opt-out: a person cannot hide their values marked for members.
- 2026-12: a form with answers may still change its marks (not its questions): the answers stay valid, and the values are written again.
- 2026-12: the site-specific code that showed one site's onboarding answers with labels kept in the code was removed; the site's form carries its own keys and labels.
