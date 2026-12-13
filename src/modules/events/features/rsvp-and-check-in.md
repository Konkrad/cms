---
status: shipped
code:
  - src/modules/events/services/participation.ts
  - src/modules/events/waitlist.ts
  - src/modules/events/services/free-rsvp.ts
  - src/modules/events/services/tickets.ts
  - src/modules/events/services/team.ts
  - src/modules/events/admin/scan.tsx
  - src/modules/events/services/photos.ts
  - src/modules/events/admin/people.tsx
  - src/modules/events/admin/people-data.ts
  - src/modules/events/admin/list-data.ts
tags: [events]
---
# RSVP and check-in

How people say they come, how they are let in, and who counts as having come. Part of [[events]]; online events in [[online-meetings]].

```mermaid
flowchart LR
    R["RSVP<br/>yes / maybe / no"] --> T{"Event has exactly<br/>one product, and it is free?"}
    T -- yes --> FT["Free ticket issued<br/>(cancelled again on 'no')"]
    T -- no --> N["Only the answer is stored"]
    B["Ticket bought"] --> Y["RSVP set to yes"]
    C["Team ticket<br/>(organiser adds a helper)"] --> Q
    FT --> Q["QR code under<br/>'My tickets'"]
    B --> Q
    Q --> S["Scanned at the door<br/>(once)"]
    S --> A["Came: People list,<br/>event photos, statistics"]
    J["Joined online<br/>(personal link)"] --> A
    O["Marked by<br/>an organiser"] --> A
```

## Rules
- **RSVP** (going / maybe / not going) needs a login and is free; it says nothing about capacity. For an event that signs up on the organiser's site it is only a note for others (no event questions); for an event people apply to, only accepted applicants can say they go ([[event-signup]]).
- If an event has exactly one product and it costs nothing, answering "yes" or "maybe" issues a free ticket automatically, and "no" cancels it again (unless it was already scanned).
- Buying a ticket ([[ticket-checkout]]) sets the RSVP to "going".
- **Waitlist:** before ticket sales open, or while an upcoming event has no tickets yet, logged-in people can only say "maybe" (**Join Waitlist**). When the sales start of a ticket group is reached, everyone who said yes or maybe and has no order yet (paid or waiting for payment) gets one email that tickets are on sale, with a link to the event. Once per event, even when more ticket groups open later. People can turn this email off in their settings.
- Sales that opened more than a day before the check sees them are not announced, so events already on sale got no email when this started. The check runs every 15 minutes.
- The event page lists who is going or maybe going (name, picture, city and country) to logged-in members only; guests see just the number ([[accounts-and-login]]).
- **Team tickets:** organisers give their team (volunteers, speakers, crew) free tickets that use the event's places ([[event-organisers]]). There is no other way to hand out free tickets.
- **Check-in:** a managing role scans the QR code with a phone. A ticket can be scanned only once; a second scan shows when it was used.
- **Came** = on a scanned ticket (a scan lets in everyone on it), joined through their personal link ([[online-meetings]]), or marked by an organiser.
- **One list of people:** the event's **People** tab lists everyone signed up (a ticket or a "yes") with whether they came and how, their food preference and photo consent, searchable by name, filterable by came / not yet, and exportable as a spreadsheet file. It shows no email addresses: organisers reach people through the event's updates. The camera scanner opens from there. The admin events list counts the same people: "N signed up" before the event, "N of M came" after it.
- **Marking by hand:** in that list, organisers ([[event-organisers]]) mark or unmark anyone who signed up (also companions without an account): someone who forgot their ticket, a broken scanner, an online event. A scanned ticket stays scanned.
- Having come unlocks the event's **photos** for that person, companions included, and counts in the [[statistics]].
- Participation [[badges]] count a "yes" to past events, not whether someone came.
- Organisers see participants (with food preference and photo consent, see [[user-requirements]]), who came and all tickets in the event's admin pages.

## Decisions
- RSVP and tickets are separate, so a free meetup needs no checkout, while a ticketed event still counts real places.
- 2026-11: "came" is per person, not per ticket: joining online and marking by hand count like a scan, and companions on a scanned ticket now see the photos too.
- 2026-11: the waitlist is told when ticket sales open (#144). The waitlist stays a "maybe" rather than a separate list, so everyone who showed interest is told; people who already ordered are not. The date of someone's first yes or maybe is kept, for the [[statistics]].
- 2026-12: free tickets by hand were replaced by team tickets, which use the places of their ticket group and are refused when it is full (#151).
- 2026-12: the People tab no longer shows or exports email addresses, so organisers of a chapter event never see members' addresses; the events list counts the same people as the People tab (it used to count only "going" replies, so ticketed events showed 0).
- **Open:** tickets on sale as soon as they are added (no sales start), or a sales start moved to the past, send no email.
- **Open:** a separate waitlist, if "maybe" turns out to reach people who only meant "perhaps".
