---
status: partial
code:
  - src/modules/matrix/module.ts
  - src/modules/matrix/sync.ts
  - src/modules/matrix/requirements.ts
tags: [matrix, module]
---
# Matrix chat

Gives every chapter its own chat room on the organisation's Matrix server, grouped in one space for the organisation. Members who give their Matrix ID are invited automatically.

```mermaid
flowchart LR
    M["Member gives their<br/>Matrix ID in settings"] --> S["Every 15 minutes:<br/>compare site and server"]
    J["Joins or leaves<br/>a chapter"] --> S
    S --> R["Chapter room<br/>(invite / remove)"]
    S --> SP["Organisation space<br/>(holds every room)"]
```

## Rules
- One private, invite-only room per chapter, named like the chapter and renamed with it. All rooms sit in one space named after the site.
- A room's people are the chapter's members, including members of groups below it ([[scopes-and-roles]]). Only members who gave a Matrix ID are invited; the field is in their settings and can stay empty.
- Everyone in any room is also invited to the space, so they find the organisation's other rooms.
- Someone who leaves the chapter, deletes their account or changes their Matrix ID is removed from the room (and the new ID invited).
- The Matrix ID is a private answer of the person ([[user-requirements]]); only the sync reads it.
- Which kinds of groups get a room (chapters by default), the space name, the server and the bot account are settings of the installation. Without a server nothing happens and the field is not shown.

## Decisions
- 2026-12-14: one room per chapter on our own tuwunel server, members invited when they join (#81, Konrad).
- **Open:** creating accounts on our server for members without Matrix, and a web client hosted on the site.
- **Open:** bridging (puppeting) the rooms to Telegram and WhatsApp, experimental.
- **Open:** rooms of deleted chapters stay on the server.
