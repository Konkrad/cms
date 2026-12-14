---
status: partial
code:
  - src/modules/marketing/module.ts
  - src/modules/marketing/formats.ts
  - src/modules/marketing/service.ts
  - src/modules/marketing/publish.ts
  - src/modules/marketing/publisher.ts
  - src/modules/marketing/admin/marketing.tsx
  - src/modules/marketing/admin/marketing-data.ts
tags: [marketing, module]
---
# Marketing

Lets the organisation's admins write a piece once (a title, a text, a picture and a video) and publish it in several formats: a note or article on the website, an Instagram post, reel or story, a LinkedIn post, a Telegram post. The work starts from the format, not from the network. One page lists the pieces together with the website's [[notes-and-articles]], so marketing and website news are planned in one place.

```mermaid
flowchart LR
    P["Piece<br/>(text, picture, video)"] --> F{"Ticked formats"}
    F --> W["Website note / article<br/>(published by the site)"]
    F --> S["Instagram, LinkedIn,<br/>Telegram posts"]
    S --> N(["n8n workflow"]) --> X(["The networks"])
```

## Rules
- Only admins and moderators of the organisation use the Marketing page (not chapters).
- Each format says what it needs: Instagram reels need a video, posts and stories a picture or a video, articles a title, everything except stories a text; texts longer than the network allows are refused when saving. A format can get its own text instead of the piece's.
- The shape and length of a video are only hinted at, not checked: a network that refuses it makes the post fail, with its reason.
- A piece is a draft, goes out now, or at a set time. Every minute the site sends what is due ([[background-jobs]]).
- Website formats become a public note or article of the organisation by the piece's author; review applies as for any note or article ([[review-flow]]). A note has no picture, so it links to the picture or video.
- Social formats are handed to an n8n workflow of the installation, which posts them with its own connections to the networks and reports the link back. Without that connection only the website formats can be ticked.
- A failed post shows why and can be tried again. A post that is out (or on its way) stays when the piece is changed; deleting a piece does not take its posts offline.
- Notes and articles written on their own also show on the page, with a link to their edit page.

## Decisions
- 2026-12: one page, driven by formats; n8n behind a small adapter instead of a posting service, so the networks are connected in n8n and another service can be added later (Konrad, project thread).
- 2026-12: videos are stored as uploaded (no cropping or converting).
- **Open:** Telegram stories (a channel cannot post stories); analytics; chapters doing their own marketing.
