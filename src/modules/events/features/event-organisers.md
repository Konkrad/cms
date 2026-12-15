---
status: shipped
code:
  - src/modules/events/services/attendance.ts
  - src/modules/events/admin/team.tsx
  - src/modules/events/services/team.ts
  - src/modules/events/admin/people.tsx
  - src/modules/events/admin/event-guards.ts
  - src/core/registry/module-admin.ts
tags: [events, roles]
---
# Event organisers

An event has a **team**: its creator, organisers who **run this one event** without any role on its scope ([[scopes-and-roles]]), and helpers (volunteers, speakers, crew) who work at it without admin access. A team member can get a free team ticket that uses one of the event's places. Part of [[events]].

```mermaid
flowchart LR
    add["Add to team<br/>(creator or chapter managers)"] --> role{"Role"}
    role -- organiser --> run["Runs the event:<br/>edit, people, check-in, updates"]
    role -- "volunteer, speaker, crew" --> help["On the team,<br/>no admin access"]
    add -. "optional" .-> ticket["Free team ticket<br/>(one place of its ticket type)"]
    ticket --> door["Scanned or marked<br/>= came"]
```

## Rules
- The **Team** group at the top of the table on the event's **People** tab lists the creator and everyone added, each marked with their role: Creator, Organiser, Volunteer, Speaker or Crew. Someone on the team who also signed up keeps their ticket and check-in there.
- Organisers of an event are its creator and the team members with the Organiser role. Volunteers, speakers and crew have no admin access to the event; for them it is like being signed up.
- The team is shown on the event's page as **Speakers & team**, each with their role, to everyone; guests see first names only and no pictures ([[events]]).
- An added organiser can, for this event only: edit it, see who signed up, accept or reject applications ([[event-signup]]), mark and scan who came ([[rsvp-and-check-in]]), see its statistics and post updates.
- They reach the event's admin pages directly; the rest of the scope's admin area (other events, members, settings) stays closed to them.
- Only the creator and the scope's managers change the team: a signed-up person or a team member through the ⋯ menu of their row (Make organiser, Make volunteer, Make speaker, Make crew), anyone else through **Add to team**, a dialog that finds members by name as you type, then asks for a role and an optional ticket type. Remove from team is in the ⋯ menu and asks first. Only people with an account can be added.
- **Team ticket:** when a ticket type is picked, the person gets a free ticket of it, unless they already hold a ticket for the event. It uses one place of that type and its ticket group, like a sale, and is refused when no place is left (a hotel bed is a bed, so crew places are a ticket group of their own). The Sign-up tab shows per ticket type how many tickets are team tickets and how many places are left.
- Removing someone from the team takes back their team ticket and frees its place, unless it was already scanned (then they came, and the ticket stays).
- Team members count as having come only once their ticket is scanned or an organiser marks them ([[rsvp-and-check-in]]).
- Images and event photos are uploaded by the scope's managers; the stored proposal and debrief answers are read by them too (organisers submit them on the event's Overview tab).
- Everyone who runs the event (organisers included) can delete it, at the bottom of the Details tab after ticking a confirmation; it then disappears from the site and the admin list.
- The creator always counts as an organiser, also after losing their role on the scope.
- Anyone with a managing role on the event's scope or above can do everything an organiser can, as before.

## Decisions
- 2026-12: the separate organisers section with its own search became part of the People table (a Team group, a ⋯ menu per row, one Add to team search), because it took too much space; the search is where volunteers will be added too (#151).
- 2026-11: organisers are added per event rather than given a role on the scope, so a helper for one evening sees nothing else of the chapter.
- 2026-12: helpers (volunteers, speakers, crew) joined the team next to the organisers, with a free team ticket from a ticket type the organiser picks that uses one of its places (#151). It replaced the platform admins' "free tickets by hand", which created accounts that could not sign in and ignored how many places were left.
- 2026-12: the team is listed on the event's page with roles, since speakers are a reason to come and were only known in the admin.
- **Open:** adding people without an account (decided 2026-12 to wait: an email invitation that creates the account only when accepted).
- **Open:** helpers' participation badges; whether helping should count like taking part, or earn a badge of its own.
- **Open:** let organisers upload event images and photos.
