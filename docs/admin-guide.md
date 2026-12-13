# Admin guide

A tour of everything manageable in the admin area. See [Roles &
Permissions](./roles-and-permissions.md) for who can see what. The
organisation and every chapter have their own admin area (`/admin/root` for
the organisation, `/admin/<chapter>`, e.g. `/admin/germany.berlin`); `/admin`
opens the highest one you manage. On a site with chapters, the chapter's name
at the left of the top bar is a menu to the others you manage.

The admin area deliberately looks the same on every deployment of this
platform, regardless of the public site's branding, so this guide applies
no matter which community or organization you're managing.

![Admin dashboard nav](./images/admin-event-create.png)
*The admin menu is one bar across the top: Overview (what is waiting for you
and the headline figures) and Reviews, then the daily work (Events,
Notes, Articles, Members), then three menus: More (Pages, Elections, Deals,
Jobs, Forms), Setup (Badges, Qualifications, Organisation or Chapter settings)
and, for the organisation only, System (Payments: every payment with its
status, filtered by module and status, linked to its item, with Refund; System
health: failed messages, scheduled jobs and handlers). A line above every page
shows where you are (Overview › Setup › Badges). A chapter's admin has no
Badges and no System menu, and is limited to that chapter and the chapters
below it.*

## Content

- **Notes** — short news of the site or a group ("Doors open at 18:00"): text and
  links only, at most 1000 characters, no title and no image. Write one with
  **New note** on the Notes list. Anything longer is an article.
- **Articles** — long-form news with a title, an optional featured image (shown on
  the article, its card and the hero block, and when the article is shared) and full
  formatted text. Create them under Articles → New article.
- Notes and articles appear together, newest first, in the news (the **Stream**
  page block, a group's page, the archive at `/archive/all`). A Stream block can also
  show notes only (a "short stream") or articles only; the archive has
  `/archive/notes` and `/archive/articles`. Both can be *about* an item (pick it
  under "About" when editing), such as an event: they then also show under it.
- **Event updates** — on an event's admin page, the *Updates* tab has *Write note*
  (e.g. "Doors open at 18:00") and *Write article* (the announcement, the recap).
  They show under the event on its page, newest first.
- **Pages** — full pages (like the homepage, "About Us," or a community's
  landing page) built with a visual, drag-and-drop page builder out of
  reusable content blocks (a hero banner, an events list, a text section,
  and so on). Pages and the site menus are managed on the top level only;
  a chapter has no Pages entry.
- **Links and addresses** — every event, note, article, job, deal and election has one
  address under the group that owns it (`/germany/berlin/events/summer-bbq`);
  the same item opened under another address is forwarded there. Links you
  pick in a menu or a page block's link field, and links to this site pasted
  into a text, point at the item itself, not at its address:
  renaming or moving a group, or renaming a page, never breaks them, and a
  link to something that was deleted simply disappears (its text stays). In a
  menu's URL field you can also type a group as `root/germany/berlin` or its
  listing as `root/germany/berlin:events`.
- **Visibility** — notes, articles and events are *Public* (everyone; also listed on
  every group above), *Members* (members of the group and the groups below
  it) or *Representatives*. A representative's new public content is published
  after review (see Reviews below). A group's pages list its own items, those of the
  groups above it (labelled with their source) and the public items of the
  groups below it.
- **Deals** — member discounts and perks listings, managed on the top level only.
- **Jobs** — the job board. Members can submit listings from the public
  site; they are approved in Reviews. The job board is managed on the top
  level only; a chapter has no Jobs entry.

## Reviews

The **Reviews** section of a group lists what waits for your decision: public
notes, articles and event proposals from the groups below that you may decide
(as a coordinator, an admin above them or a platform admin), with the proposal
answers. *Approve* publishes the item (an approved event also gets its
announcement note); *Reject* needs a comment, which the author sees. Below the
queue, **Your submissions** shows what you submitted, its state and the
reviewer's comment. Coordinators see only this section. See
[Roles & Permissions](./roles-and-permissions.md#reviews) for who reviews what.

## People

- **Users** — the member directory.
- **Groups / Group settings** — the group's name, description and page
  images, its sub-groups (create a region or chapter with a URL slug),
  deleting an empty group and, for platform admins, moving a group.
- **Members** (below the top) — the group's members, adding and removing
  them, and granting or revoking roles (see [Roles &
  Permissions](./roles-and-permissions.md)).
- **Tags** — freeform labels applied to members or content, which can also
  be assigned automatically (e.g. approving a qualification can assign a
  tag — see [Qualifications](./qualifications.md)).

## Events

The full event lifecycle — see [Event & Ticketing
Flow](./event-ticketing-flow.md) for a detailed, illustrated walkthrough.
The events list has a **Statistics** tab; a row opens the event. The event's
date and status (draft, in review, published) stay under its title. Its tabs:

- **Overview** — at the top a row of steps (Prepare, Approval, Sign-up,
  Event, Photos, Debrief) shows where the event stands and links to what is
  due now. Then what needs you: for a draft, *Submit for review* (a chapter
  event also fills in the *Event proposal* form; "Post an announcement note" adds a
  note once it is approved), the reviewer's comment if it was sent back, and after
  a chapter event the *Event debrief* (asked by email once, and reminded a week
  later; the reviewer is told when it is in). Then the figures: sign-ups, sales and
  who came. The events list shows overdue debriefs (asked a week ago or more).
- **Details** — what the event is, in three parts: *Content* (title, description,
  images), *When and where*, *Visibility*; and deleting the event
- **Sign-up** — how people sign up, one choice: **RSVP** (say "going", no limit,
  no ticket), **Tickets** (limited places and a ticket each, free or paid), **By
  applying** (the organisers pick; with ticket groups accepted people get a
  ticket), or **On the organiser's own site** (a link). With tickets,
  the ticket groups and their products follow (see the ticketing doc): each group
  with its places taken, whether it issues QR tickets and when it is on sale
  (**Edit** changes these), its products with sold, team tickets and places left.
  Picking RSVP removes unsold ticket groups after Save asks to confirm; once
  anything was sold or handed out the event stays with tickets. Organiser's site: no tickets here.
- **People** — the applications waiting (events that take applications), then
  one table: the **Team** (creator, organisers, volunteers, speakers, crew) above everyone signed up, with
  whether they came, food preference and photo consent. Search, a came /
  not yet filter, CSV export, **Scan tickets** (the QR scanner for the door) and
  **Add to team** (a dialog: find a member as you type, pick a role and
  optionally a free team ticket); a row's ⋯ menu changes someone's role or
  removes them
- **Updates** — notes and articles about the event
- **Photos** — always there; uploads open when the event starts (until then
  the tab says from when): upload photos; only the people who came
  (were checked in) see them
- **Orders** — only when the event sells tickets: paid, pending, canceled and
  refunded orders (the payments themselves are under **System › Payments**)

## Governance

- **Elections** — community leadership election cycles. Create a cycle,
  then add the positions members can apply for.

## Forms

A form builder for anything that collects structured answers: surveys (a page
of their own and the survey page block), the onboarding survey, event
proposals and debriefs. Every group has its own forms; responses can be viewed
and exported.

- **Purpose** — a form used by a workflow has a purpose (*Onboarding survey*,
  *Event proposal*, *Event debrief*, …). Under **Active forms**, each group
  picks the form a workflow uses for it and the groups below; a group that
  picks none uses the one of the nearest group above. A group can pick its own
  forms or those of the groups above it.
- **Locked forms** — once a form has an answer its questions can no longer be
  changed (its title and settings can), so stored answers always match their
  questions. To change the questions, **Duplicate** the form, edit the copy and
  make it the active one.
- Answers are checked on the server against the questions; text answers are
  stored and shown as plain text.
- **Onboarding survey** — while an *Onboarding survey* form is active for the
  whole site, every member fills it in once during setup (after their profile
  and location), before they can use the site. With no active onboarding form
  the step is skipped.

## Qualifications

See [Qualifications](./qualifications.md) for the full picture — in short,
this manages a membership-tier verification process: admin-defined
qualification types, member claims against them, an approve/reject review
queue, and QR codes for verifying someone in person. Always managed
platform-wide, even for a community representative.
