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
- Organisers of an event: its creator and the people added on the event's **Organisers** tab.
- An added organiser can, for this event only: edit it, see who signed up, accept or reject applications ([[event-signup]]), mark and scan who came ([[rsvp-and-check-in]]), see its statistics and post updates.
- They reach the event's admin pages directly; the rest of the scope's admin area (other events, members, settings) stays closed to them.
- Only the creator and the scope's managers add or remove organisers. Free tickets by hand stay with platform admins.
- Images and event photos are uploaded by the scope's managers; the stored proposal and debrief answers are read by them too (organisers submit them on the Review tab).
- The creator always counts as an organiser, also after losing their role on the scope.
- Anyone with a managing role on the event's scope or above can do everything an organiser can, as before.

## Decisions
- 2026-11: organisers are added per event rather than given a role on the scope, so a helper for one evening sees nothing else of the chapter.
- **Open:** let organisers upload event images and photos.
