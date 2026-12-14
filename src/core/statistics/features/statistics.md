---
status: shipped
code:
  - src/core/statistics/statistics.service.ts
  - src/core/statistics/suppress.ts
  - src/core/admin/StatBars/StatBars.tsx
  - src/routes/admin/[scope]/statistics/index.tsx
  - src/modules/events/services/statistics.ts
  - src/modules/events/settings.ts
  - src/modules/events/services/participation.ts
  - src/modules/events/admin/statistics.tsx
  - src/modules/events/admin/SalesFunnelChart.tsx
  - src/modules/events/admin/ChannelFunnelSection.tsx
  - src/modules/events/channel.ts
  - src/core/registry/statistics.ts
  - src/modules/qualifications/service.ts
tags: [admin, statistics]
---
# Statistics

Who the members are, whether they come to events (and whom we have lost), as counts. Three levels: the whole site (root), any scope below it (a region, a chapter) and one event. Each scope shows its own events or, with a switch, everything below it, and can compare the chapters below.

```mermaid
flowchart TD
    Root["Platform: everyone<br/>compare all chapters"] --> Region["Region: its members<br/>own events or everything below"]
    Region --> Chapter["Chapter: its members<br/>and events"]
    Chapter --> Event["Event tab: who came<br/>interest to purchase"]
```

## Where
- **Statistics** in the admin area of every scope ([[admin-area]]), for anyone with a managing role there.
- A few headline figures (members, new in the last 30 days, new members per month) also on the scope's admin **Overview** ([[admin-area]]).
- The **Statistics** tab of an event in the events admin ([[events]]).
- Modules add their own section to the scope page (the events module adds events), and can add a breakdown of people wherever people are counted (the qualifications module adds "by qualification").

## What a scope shows
- Members and new members in the last 30 days.
- New members and published notes and articles per month, the last 12 months.
- Who the members are: birth period, gender, membership tier ([[membership-tiers]]) and where they live (country and city).
- By qualification ([[qualifications]]): how many members hold each one, and how many hold none. With one qualification per batch ("Graduate 2019", "Graduate 2020") this is the cohort breakdown.
- **How engaged are the members?** The scope's members as core, regular, occasional, lost, new or never came (see *Engagement* below); which events they come to: only chapter events, only global events, both, none; and how: only in person, only online, both, none.
- **Only this level / including everything below:** a switch for the events part. "Only this level" counts the scope's own events (on the platform: the global events; on Germany: events Germany organises itself); "including everything below" adds every scope below. Pages open on this level, the platform page on everything. Members always count with everything below, since membership counts upward. The choice is in the address, so a view can be linked.
- **Compare chapters:** a button that ranks the scopes below by people who came in the last 12 months, with members, events and core or regular members, each linking to its own statistics page. By default the lowest scopes at any depth (every chapter, with its region next to it); "one level below" ranks the scopes directly below instead (on the platform: the regions).
- Events of the scope and below: events and people who came per month, tickets not used, how often people came (once, 2 to 4 times, 5 or more), who came in the last 12 months, where they live and from which chapter.

## What an event shows
- From RSVP to the door: said yes (maybe, no), tickets issued and for how many people, people who came, tickets not used once it is over.
- With whom: per order, came alone, with one more person, or as a group of 3 or more; companions without an account.
- By qualification, as for members.
- How engaged the people who came were before this event: first event, new, came back after being lost, occasional, regular, core.
- Where the people who came live: country and city, and from how many countries. Useful for international events.
- Birth period, gender, tier, and home chapter (this chapter, another chapter, none; not on the root, where everyone belongs).
- Tickets sold and revenue per ticket type (paid orders).
- **From interest to purchase** (events that sell tickets): how many people were interested, started a checkout and bought, with the share kept at each step and the lost prospects (interested but did not buy: never started a checkout, or left it unpaid). One chart shows the three as nested areas, day by day, so the gaps are the lost prospects and the slope of "bought" is the sales timeline; the event's start is marked. Hovering a day shows its totals.

## Rules
- **Nobody is shown individually.** Only counts leave the server. In the home-chapter breakdown and the module breakdowns (e.g. qualifications) a group of 1 to 4 people reads "fewer than 5"; when exactly one group would be hidden, the next smallest is hidden too, so it cannot be worked out from the total.
- **Birth period, gender and membership** are shown with exact counts, small groups included: the period is already coarse, and the pages are for the scope's managers only.
- **Places** (country, city) are named only with 5 or more people; smaller ones are merged into "Other (N places)", so a place with one or two people is never named. "Other", "not given" and the number of different countries name no place, so they are shown as they are.
- Plain counts that organisers already see in the attendance list (tickets, orders, party sizes) are shown as they are.
- **Member of a scope** = member of it or of a scope below it, since the first join ([[scopes-and-roles]]). On the root: every account.
- **Engagement** is measured against the events a person could have attended: those of their chapters and the chapters above, global events, and any event they did attend, since they joined. Of the last 12 of those:
  - **core** = came to at least half,
  - **regular** = at least a quarter,
  - **occasional** = less,
  - **lost** = none, but came to an event before,
  - **new** = came, but has had fewer than 4 events to attend so far: too early to rate,
  - **never** = never came.

  So it follows each chapter's own rhythm: 12 events can be three years in a small chapter and six months in a busy one. The number of events, both thresholds and the minimum for "new" are settings of the site. Logins do not count. On the event tab it is measured just before the event.
- **Global events** are the root's events; **chapter events** are those of any other scope.
- **Came / took part** = on a scanned ticket, joined through their personal link, or marked by an organiser ([[rsvp-and-check-in]]). In person = scanned, or marked at an in-person or hybrid event; online = joined through the link, or marked at an online event. Birth period, gender, tier and home chapter only count people with an account.
- **By qualification** counts approved qualifications only; someone with two counts in both groups.
- **Interest to purchase** counts people with an account, each from their first step: **interested** = said yes or maybe (joining the waitlist before ticket sales open is a maybe), or started a checkout; **started a checkout** = has any order, paid or not; **bought** = has a paid order (refunded ones no longer count). Each step is part of the one before. Interest counts from the first yes or maybe, which is kept when the answer changes (buying turns a maybe into a yes); answers given before 2026-11-29, when that date started to be kept, count from the day they were last changed. The days run from the first interest to the event's start (or today, if it has not started), and on to the last purchase after it; at most the last 12 months of that.
- **By channel:** links to an event can carry a channel code (`?utm_source=instagram`). Following one remembers the channel's name for 7 days in a cookie that holds nothing else (a newer link replaces it); it is stored with the person's first yes or maybe and with their orders, never for people who only look. Each person counts for the channel of their first step (first yes or maybe, or first order). Names are lower-cased and kept to letters, digits, `-` and `_`, so "Instagram" and "instagram" are one channel. Channels with fewer than 5 interested people are merged into "Other"; people without a code are "Direct / unknown"; a row with fewer than 5 people shows no numbers. The page also builds a link for a channel, so organisers use the same codes.

## Decisions
- 2026-11: three levels (site, chapter, event) in the admin area. No page views or visitor tracking in the CMS: that is left to a third-party tool.
- 2026-11: engagement is a share of the events a person could attend, not fixed months or years, so it fits small and busy chapters alike; the score is only counted, never shown or stored per person (no profiling). Newcomers are "new" until they have had a few events to attend, so one event does not make anyone core.
- 2026-11: activity means coming to events, not logging in: what matters is whether members take part, whom we lost, and who only comes locally or only globally.
- 2026-11: monthly numbers as columns (time left to right), shares of a whole (engagement, chapter or global, in person or online, home chapter, party size) as one stacked bar with numbers, named groups as bar lists. No pies, no second scale.
- 2026-11: small groups hidden from 5 where a group says something about a person beyond the profile (home chapter, module breakdowns such as qualifications); birth period, gender and membership are shown exactly (see below).
- 2026-11: "where they live" is the country and city of residence people give at sign-up. Nationality is not asked; if a community wants it, it belongs in its onboarding form.
- 2026-11: countries are counted by their code, so the same country is never split into two spellings, and named in the site's language (#138). People whose country was entered before as text count as "not given" until they change their location.
- 2026-11: cohorts (batch, graduation year) are one qualification per batch, grouped by qualification; no separate cohort field. A group field for qualification types (all graduates, periods) only if the list gets too long.
- 2026-11: gender and membership with exact counts too: gender is no secret to anyone who was there, and the statistics are only for the scope's managers.
- 2026-11: people are counted by the birth period they gave ([[user-requirements]]), not by age; the periods that occur are listed, oldest first, with exact counts: a period of 5 or 10 years is anonymous enough, so small groups are not hidden there.
- 2026-11: online attendance is checked through personal join links ([[online-meetings]], #137); a "yes" alone no longer counts as taking part.
- 2026-11: later, not now: a +1 on free-event RSVPs and a standard feedback email after events.
- 2026-11: sales over time and lost prospects in one chart rather than two (#59): cumulative counts of interested, checkout and bought per day, nested, so the gaps between the areas are the people lost at each step. Only people with an account count, since an order always has one and an answer needs one.
- **Open:** add how long people have been members.
- 2026-12: which channel brings buyers is counted from campaign codes on links, not from visits or the referring page (social apps often strip it), and only for people who take part anyway (#145). The channel of the first step counts, because that is where the person first heard of the event.
- **Open:** the channel cookie must be named in the site's privacy policy; the campaign name (`utm_campaign`) is not used yet.
- 2026-11: the date of a person's first yes or maybe is kept, so a waitlisted buyer counts as interested from the day they joined the waitlist, not the day they bought. Older answers are not back-filled.
