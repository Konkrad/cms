---
status: shipped
code:
  - src/modules/elections/module.ts
  - src/modules/elections/service.ts
  - src/modules/elections/pages.ts
  - src/modules/elections/schema.ts
  - src/modules/elections/review.ts
  - src/modules/elections/access.ts
  - src/modules/elections/useElectionHistory.ts
tags: [elections, module]
---
# Elections

Board elections: admins open an election with positions, members apply as candidates, admins approve candidates, and voting happens on an external voting tool.

```mermaid
stateDiagram-v2
    [*] --> draft: admin creates election and positions
    draft --> open: applications open
    open --> voting: applications closed, link to the voting tool
    voting --> closed: done
```

## Rules
- Election pages need a login. A draft election is visible to admins only.
- **Applying:** while an election is open, a logged-in member applies for a position with three short answers (why, experience, goals). An election can require a membership tier ([[membership-tiers]]); without it, applying is refused.
- A position can state how many candidates it takes.
- Every application is decided in the **Reviews** queue ([[review-flow]]) by an admin, moderator or representative of the election's chapter or above, who sees the three answers there. The decision comment is kept on the application; only the applicant sees it. The applicant is emailed either way.
- Approved candidates are shown on the election page.
- The actual vote happens outside the CMS, through the voting link of the election.
- Admins of the organisation and of any chapter run elections for it. Their elections list also shows the chapters below, with a Chapter column saying who runs each one.
- **Who an election is for:** the organisation's elections are for every logged-in member. A chapter's (or a country's) election is for the members of that chapter and of the chapters below it, and for people with a role there; nobody else sees it, opens it or applies. Seeing an election does not mean being able to apply: a required membership level is checked when applying, and once voting starts nobody applies.
- **Finding an election:** there is one Elections page. It lists every election open for applications or voting that is for the person, each marked with the chapter that runs it. A chapter's elections address leads to the same page. Each election has its own page under its chapter; its admin page has "View on site" and "Copy link", so organisers can share it in a note or an email.
- People follow their own applications (status, date and the reviewer's feedback on a rejection) in the Election History section of their personal home ([[personal-home]]).

## Decisions
- Voting itself is left to a dedicated tool; the CMS handles candidates and information.
- 2026-11: applications moved from the election's admin page to the site-wide [[review-flow]], keeping who decides.
- 2026-11: elected candidates get no board badge automatically; this is not wanted, admins add it by hand ([[badges]]).
- 2026-12: one Elections page instead of one per chapter, because there are few elections at a time and people look for theirs, not a chapter's. A chapter's election is for its members only, so the page shows people the organisation's elections and their own chapters'. Organisers share an election's own link from its admin page. Nobody is emailed when an election opens; organisers announce it themselves.
- 2026-12: the separate "My Election Applications" page was dropped; the profile is the one place for a person's own things, and its election section now shows what that page showed.
- **Open:** the Election History on the personal home appears only once a person has applied, so "My applications" leads to a home without it before then.
- **Open:** a note's "About" link to an election shows only on the note's own page, not on its card in the news.
