---
status: shipped
code:
  - src/core/reviews/reviews.ts
  - src/core/reviews/define.ts
  - src/core/content/content-review.ts
  - src/routes/admin/[scope]/reviews/index.tsx
tags: [foundation, reviews]
---
# Review flow

The one approval flow of the site. Everything that waits for someone's approval goes through it and is decided in the **Reviews** section of the admin area. Roles: [[scopes-and-roles]].

| What | Needs review when | Who decides |
|---|---|---|
| Notes, articles, [[event-proposals]] | it is public and the author is below coordinator of its scope | coordinators, admins and moderators of a scope **above** it |
| [[jobs]] | the poster does not manage the organisation | admins, moderators and representatives of the organisation (every listing belongs to it) |
| [[elections]] applications | always | admins, moderators and representatives of the election's scope **or above** |
| [[qualifications]] claims | always (QR codes are approved at once instead) | admins, moderators and representatives of the root |
| [[event-signup]] applications | always | the event's organisers, and admins, moderators and representatives of the event's scope **or above** |

Platform admins may always decide; nobody decides their own submission. A kind of item can name people who decide that one item whatever their roles (an event's organisers); they decide on the item's own admin page, the others in the queue.

```mermaid
flowchart TD
    A[Submitted] --> R{Review needed<br/>for this kind of item?}
    R -- no --> PUB[Published / approved directly]
    R -- yes --> Q[Waits in the Reviews queue]
    Q --> D{Someone allowed to<br/>decide this kind}
    D -- approve --> PUB
    D -- reject + comment --> E[Back to the author] --> A
```

## Rules
- **Request email:** for content, the coordinators of the nearest scope above that has any; for the other kinds, the managers of the nearest scope (starting with the item's own) that has any; the platform admins when nobody qualifies. It cannot be turned off.
- **Decision email:** the author is told either way. Job posters hear about an approval through the job's own email, which they may turn off; rejections always come from the review flow.
- A kind of item may send these emails itself, in its own words: event applications tell the organisers about a new application and the applicant about the decision, since "published" and "submit it again" do not fit an application.
- A rejection needs a comment. The author sees it (on the item's admin page, next to their job listing or application).
- While waiting, content is invisible except to its author and its reviewers, who can preview it (a pending job listing too).
- The queue lists only what the viewer may decide, filtered by kind and chapter. The title opens the answers that came with a submission (an event proposal form, an election application's motivation); the sender's name opens their profile.
- After the decision, the owning feature does its part (publish the event, approve the listing, grant the qualification) in the background, retried until it succeeds ([[background-jobs]]).
- An item deleted while waiting disappears from the queue.
- Content edits after an approval are not reviewed again; a rejected job listing goes back to review when its poster edits it.

## Decisions
- 2026-11: one review flow for content, jobs, election applications and qualification claims (before, each module had its own approve/reject buttons). Each kind keeps its earlier rule of who decides; the queue, comments, emails and history are now the same everywhere.
- Content needs approval from **above** (it travels up to the parents' pages); jobs, applications and claims are decided by the scope's own managers, as before.
- 2026-12: job listings are reviewed only by the organisation's managers, where they are managed; chapters no longer see them ([[jobs]]).
- Features never decide for themselves whether review is needed; they declare their rule and core applies it.
- 2026-12: the admin queue no longer lists the viewer's own submissions: people follow those where they manage the item, not in the admin.
- 2026-11: event applications use this flow too, rather than an approval of their own: the event's organisers decide them (they know who fits), on the event's Applications tab, which is the same decision as in the queue (#90).
