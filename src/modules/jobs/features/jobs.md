---
status: shipped
code:
  - src/modules/jobs/module.ts
  - src/modules/jobs/service.ts
  - src/modules/jobs/actions.ts
  - src/modules/jobs/pages.ts
  - src/modules/jobs/review.ts
tags: [jobs, module]
---
# Jobs

A job board for members: anyone logged in can suggest a job listing; it goes live after it is approved in the Reviews queue ([[review-flow]]).

```mermaid
stateDiagram-v2
    [*] --> pending: member submits
    [*] --> approved: an organisation manager posts it
    pending --> approved: approved in the Reviews queue
    pending --> pending: rejected with a comment,<br/>poster edits and resubmits
    approved --> [*]: end date passed (hidden)
```

## Rules
- The job board is for logged-in people only.
- A listing always belongs to the organisation, wherever it was submitted from (a chapter's job form leads to the one form), and shows on the job board of the whole site and of every chapter.
- A listing runs for **at most 30 days**.
- A listing is approved or rejected in the **Reviews** queue by an admin, moderator or representative of the organisation. Coordinators don't decide jobs. Someone who manages the organisation can post without review.
- The member who submitted it can edit it only while it is pending; after approval only admins can change it. Members see their own submissions, their status and a rejection comment; editing a rejected listing sends it back to review.
- Reviewers can open a pending listing from the queue to read it.
- On approval the poster gets the "job approved" email, which they can turn off; a rejection always comes by email.
- Listings are managed (edited, deleted) in the organisation's admin only; a chapter's admin has no Jobs entry.
- The poster sees each of their listings as a card on their personal home ([[personal-home]]): waiting for approval, changes requested, live (with its end date) or expired.
- Text is plain formatted text, no images.

## Decisions
- 2026-11: approval moved from the jobs admin list to the site-wide [[review-flow]], keeping who decides (the scope's managers).
- 2026-12: the jobs admin is the organisation's only, not every chapter's, like pages: chapters managing their own job board was never agreed.
- 2026-12: listings are submitted and reviewed only where they are managed: every new listing belongs to the organisation, so chapters no longer review jobs. Listings filed under a chapter before stay there.
