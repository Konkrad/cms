---
status: shipped
code:
  - src/modules/events/module.ts
  - src/modules/events/admin/steps-data.ts
  - src/modules/events/pages.ts
tags: [events, overview]
---
# Events

The events module lets every scope ([[scopes-and-roles]]) organise events: in person, online or both, free or paid, open to everyone or members only ([[visibility]]). People sign up with an RSVP or a ticket on this site, by applying, or on the organiser's own site ([[event-signup]]). It is optional: an installation can switch it off ([[application-structure]]).

## An event's life

```mermaid
flowchart LR
    A["Create<br/>(admin, draft)"] --> B["Set up tickets<br/>(optional)"]
    B --> C["Submit"]
    C --> D["Published"]
    D --> E["People RSVP, buy tickets,<br/>or apply"]
    E --> F["Check-in<br/>at the door"]
    F --> G["Afterwards:<br/>photos, badges,<br/>debrief"]
```

| Step | What happens | Details |
|---|---|---|
| Create & publish | Created as a draft in a scope's admin area; published directly or after approval. | [[event-proposals]] |
| Tickets | Optional. Places come in capacity pools, shared by ticket types with a price, a per-person limit and how many people one ticket covers. | [[ticket-checkout]] |
| Sign-up | Here (RSVP or tickets), on the organiser's own site (a link), or by applying: the organisers accept or reject on the People tab. | [[event-signup]] |
| RSVP | "Going / maybe / not going", no payment, no capacity. Buying a ticket sets "going" automatically. Before ticket sales open, a "maybe" puts people on the waitlist, who are emailed when sales open. | [[rsvp-and-check-in]] |
| Buy | Questions (food, photo consent), attendee names, then payment. A €0 ticket goes through the same steps and is issued at once. | [[ticket-checkout]] |
| Team | Organisers run the event; volunteers, speakers and crew help at it and can get free team tickets that use the event's places. | [[event-organisers]] |
| Check-in | Each ticket is a QR code under "My tickets"; scanned at the door with a phone, once only. Online, everyone joins with a personal link; organisers can also mark who came by hand. | [[rsvp-and-check-in]], [[online-meetings]] |
| Updates | Notes and articles about the event appear on its page, under "Updates from the organisers", right after the description. | [[notes-and-articles]] |
| Afterwards | Photos visible only to people who came; participation badges awarded daily; the organiser is asked for a debrief. | [[rsvp-and-check-in]], [[badges]], [[event-proposals]] |

## Where events show up
- **Public:** the Events page of each scope (its own and its parents' events, plus public events from scopes below: [[visibility]]), the event's own page, page-builder blocks, the scope's home page, the sitemap (public events only), a calendar file in the ticket email (never the online meeting address: [[online-meetings]]).
- **The event's page** names the community (scope) it belongs to above the title. Then the description and the sign-up, then the overview tiles (when, with "add to calendar"; where, with a map; pictures; who is going), and below them the updates from the organisers and the tickets, beside the organiser, the community and the price.
- **The sign-up box follows the visitor's answer:** not signed up yet: buy tickets, RSVP, waitlist or why not (sales closed, sold out, log in). Said no: that answer and the buttons to change it. After the event, people who did not come only see that it has ended.
- **Taking part makes the page lean:** once someone is going (a bought ticket, or said yes), the page is about their event, not selling it: "You're going" with their ticket (more tickets if still on sale, and for free events the going / maybe / not going buttons; a paid ticket is not undone here) next to the date with "add to calendar" and the place; then the updates, the description folded away, and beside them the organiser, the team, the community and how many are going. No ticket list, no price. After the event, people who came get "Thanks for coming" and a strip of the newest photos with a link to all of them, then the recap.
- **Speakers & team:** the event's team (organisers, speakers, volunteers, crew) is listed on the event page with their role, for everyone; guests see first names only and no pictures, like the organiser.
- **Personal:** the events a person organises, goes to, holds tickets for or applied to are cards on their personal home ([[personal-home]]); "My tickets" is a tab of their own pages and in the user menu; the food preference / photo consent are in their settings.
- **Admin:** the Events section in every scope's admin area, including the root. The list has a Statistics tab. Each event has flat tabs, no sub-pages: **Overview** (first a row of **steps** from preparing the event to its debrief, see below; then what needs the organiser: submitting a draft, the reviewer's comment, the debrief of a chapter event; then the figures: [[statistics]]), **Details** (what the event is: content, when and where, visibility; deleting it), **Sign-up** (how people sign up, then the ticket groups and their products, with team tickets and places left), **People** (applications waiting, then one table of the team and everyone signed up with check-in; the camera scanner opens from here), **Updates**, **Photos** (always there; before the event it says from when photos can be uploaded), and, only when the event sells tickets, **Orders**. Tabs that do not apply are left out. The status stays in the header under the title. The Statistics page of a scope adds an events section too ([[admin-area]]).

## Steps on the Overview
One row at the top of every event's Overview shows where the event stands, for its organisers, the chapter's managers and reviewers alike. It changes nothing; it only shows the flow and links to where each step is done.

| Step | Shown | Says |
|---|---|---|
| Prepare | always | fill in and submit (a draft; to anyone else: the organisers submit it), submitted (in review), published |
| Approval | when the event needs or had one ([[event-proposals]]) | after you submit, waiting for the coordinators above, not approved (change and submit again), approved on a date |
| Sign-up | always | people signed up or going, applications to decide, a ticket group still missing, or the organiser's own site |
| Event | always | its date; done once it has ended |
| Photos | always | after the event, then upload photos or how many there are (always links to the Photos tab) |
| Debrief | chapter events while the organisation's debrief form has questions | after the event, then fill in the debrief (to anyone else: waiting for the organisers, or overdue), then done |

Each step is done (a check), due now (highlighted, with its link) or later (grey).

## Rules that hold everywhere
- Every event belongs to one scope and has one address under it ([[urls-and-pages]]).
- New event and an event's Details show the same fields in the same sections (Content, When and where, Visibility); New also asks how people sign up. An address is needed unless the event is online only, a meeting link unless it is in person only; picking the address from the suggestions stores where it is. The description is formatted text (headings, lists, links) written in the same editor as articles; unsafe parts are removed when it is saved, and links to the site keep working after renames.
- Anyone with a managing role on the event's scope or above may edit it; so may its organisers, for that event only ([[event-organisers]]).
- The food and photo answers are private; organisers see them only in the participant list.
- Messages (ticket email, sale alert, debrief, "ticket sales are open" to the waitlist) go through [[notifications]].

## Decisions
- 2026-12: the Photos tab is always shown, and before the event it says from when photos can be uploaded: hidden until the start, people told to upload photos there could not find it. Uploads before the start are refused.
- 2026-12: New event uses the same sections as the Details tab instead of one long list; until then it never sent an end time, so creating an event failed, and Details asked an online event for an address.
- 2026-12: a row of steps on the event's Overview shows the whole flow up front (approval, sign-up, photos, debrief), because each part only appeared when it was due, spread over three tabs and another chapter's review queue, so organisers could not see what comes next.
- 2026-12: the description is edited and shown as formatted text; until then the editor and the event page showed its formatting codes.
- 2026-12: the event admin became flat tabs without a Show drop-down: Overview, Details, Tickets, People, Updates and Orders (only when tickets are sold). The status page went, since the header already says it; everything about people (organisers, applications, sign-ups, who came, check-in) is one tab.
- 2026-12: Tickets became **Sign-up**: how people sign up moved there from the event form, so one tab answers "how do people get in?"; Details keeps only what the event is, in three parts. Photos got their own tab, at first shown only from the event's start (since always shown, see above), because they are something done afterwards for the people who came.
- 2026-12: the event page keeps its overview tiles, but the community running the event is named above the title and the updates moved right under the tiles: before, nothing said which community it belonged to and the updates came last, after the tickets.
- 2026-12: the sign-up box shows one view per answer (not signed up, going, said no, after the event): before, the same buy and RSVP buttons stayed after buying, so people could not tell they were signed up or where their ticket and the photos were.
- 2026-12: someone taking part gets a lean page (ticket, when and where, updates, team) instead of the sales page, and after the event the people who came see the photos right on it; the team with speakers became visible on the page, because speakers are a reason to come and were only known in the admin.

## Also see
The step-by-step guide for admins with screenshots: [event and ticketing flow](../../../../docs/event-ticketing-flow.md).
