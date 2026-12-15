---
status: partial
code:
  - src/modules/marketing/module.ts
  - src/modules/marketing/formats.ts
  - src/modules/marketing/service.ts
  - src/modules/marketing/publish.ts
  - src/modules/marketing/publisher.ts
  - src/modules/marketing/admin/list.tsx
  - src/modules/marketing/admin/edit.tsx
  - src/modules/marketing/admin/edit-data.ts
tags: [marketing, module]
---
# Marketing

Lets the organisation's admins make a piece once and send it to several channels. The work starts from the **format**, what is made, whatever the service: a short video, a story, a picture post, a text update, an article. Each **channel** (the website, Instagram, LinkedIn, Telegram) shows a format its own way: a short video is a reel on Instagram and a note with the video on the website. One page lists the pieces together with the website's [[notes-and-articles]], so marketing and website news are planned in one place.

```mermaid
flowchart LR
    F["One format<br/>(short video, story, …)"] --> C{"Ticked channels"}
    C --> W["Website<br/>(note or article)"]
    C --> S["Instagram, LinkedIn,<br/>Telegram"]
    S --> N(["n8n workflow"]) --> X(["The services"])
```

| Format | Website | Instagram | LinkedIn | Telegram |
|---|---|---|---|---|
| Short video | note linking to the video | reel | video post | video post |
| Story | – | story | – | story |
| Picture post | note linking to the picture | post | post | post |
| Text update | note | – | post | post |
| Article | article | – | post linking to the article | post linking to the article |

## Rules
- Only admins and moderators of the organisation use the Marketing pages (not chapters): the list, and a page per piece to write or change it.
- A piece has exactly one format and any number of channels; only the channels that take the format are offered.
- The format says what the piece needs: a short video a video, a picture post a picture, a story a picture or a video (no text), a text update a text, an article a title and a text. Each channel can get its own text; texts longer than the channel takes are refused when saving. On LinkedIn and Telegram an article is a short post (its title, or its own text) linking to the website article, so the website must be ticked too.
- The shape and length of a video are only hinted at, not checked: a service that refuses it makes the post fail, with its reason.
- A piece is a draft, goes out now, or at a set time. Every minute the site sends what is due ([[background-jobs]]), the website first.
- On the website a piece becomes a public note (an article for the article format) of the organisation by the piece's author; review applies as for any note or article ([[review-flow]]). A note has no picture, so it links to the picture or video.
- The other channels are handed to an n8n workflow of the installation, which posts with its own connections and reports the link back. Without that connection only the website can be ticked. Telegram stories work only for channels that may post stories.
- A failed post shows why and can be tried again. A post that is out (or on its way) stays when the piece is changed, and the piece then keeps its format; deleting a piece does not take its posts offline.
- Notes and articles written on their own also show on the page (as a text update or an article on the website), with a link to their edit page.

## Decisions
- 2026-12: one page; n8n behind a small adapter instead of a posting service, so the services are connected in n8n and another service can be added later (Konrad, project thread).
- 2026-12: formats are independent of the services, channels show them their way (Konrad: "an Instagram reel is not a format"); a piece has one format. Adding a channel or a format is one entry in the format table.
- 2026-12: videos are stored as uploaded (no cropping or converting).
- **Open:** analytics; chapters doing their own marketing; more channels (TikTok, YouTube Shorts, Mastodon, Bluesky).
