---
status: shipped
code:
  - src/modules/events/services/attendance.ts
  - src/modules/events/admin/organizers.tsx
  - src/modules/events/admin/event-guards.ts
  - src/core/registry/module-admin.ts
tags: [events, roles]
---
# Event organisers

An event can have several organisers. Besides its creator, the creator or the scope's managers can add people who then **run this one event** without any role on its scope ([[scopes-and-roles]]). Part of [[events]].

## Rules
- Organisers of an event: its creator and the people added on the event's **Settings** tab.
- An added organiser can, for this event only: edit it, see who signed up, accept or reject applications ([[event-signup]]), mark and scan who came ([[rsvp-and-check-in]]), see its statistics and post updates.
- They reach the event's admin pages directly; the rest of the scope's admin area (other events, members, settings) stays closed to them.
- Only the creator and the scope's managers add or remove organisers. Free tickets by hand stay with platform admins.
- Images and event photos are uploaded by the scope's managers; the stored proposal and debrief answers are read by them too (organisers submit them on the event's Summary tab).
- Everyone who runs the event (organisers included) can delete it, on the Settings tab after ticking a confirmation; it then disappears from the site and the admin list.
- The creator always counts as an organiser, also after losing their role on the scope.
- Anyone with a managing role on the event's scope or above can do everything an organiser can, as before.

## Decisions
- 2026-11: organisers are added per event rather than given a role on the scope, so a helper for one evening sees nothing else of the chapter.
- **Open (decided 2026-12, not built):** a **Team** list on the event's People tab with organisers and helpers (volunteers, speakers, crew). Team members get a free ticket without signing up and appear on the participant, check-in and who-came lists, marked as team; they count as having come only once scanned or marked. Helpers have no admin access. Organisers and the chapter's managers add them: existing members by search, others by an email invitation that creates the account only when accepted. A team ticket comes from a ticket group the organiser picks and uses one of its places (a hotel bed is a bed), so a separate crew capacity is a separate ticket group; each group shows sold, team, free and left places. The Organisers page moves into the People tab with it (#151).
- **Open:** let organisers upload event images and photos.
