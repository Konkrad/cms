---
status: shipped
code:
  - src/core/newsletter/newsletter.service.ts
  - src/core/newsletter/blocks.ts
  - src/core/newsletter/render.ts
  - src/core/newsletter/brevo-provider.ts
  - src/core/newsletter/provider.ts
  - src/core/newsletter/access.ts
  - src/routes/admin/[scope]/newsletter/[id]/index.tsx
  - src/routes/profile/settings/index.tsx
  - theme/emails/NewsletterEmail.tsx
tags: [content, foundation]
---
# Newsletter

The organisation designs newsletters in its admin from blocks, like pages, and sends them to the members who subscribed. A bulk-mail platform (Brevo) keeps the subscriber list and does the sending; the site's own [[notifications]] are not used for it. Issues can link to items through references, like [[pages-and-menus]].

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Sending: Send (asks first)
    Sending --> Sent: platform accepted the campaign
    Sending --> NotSent: platform refused
    NotSent --> Sending: Send again
    Sent --> [*]
```

## Rules
- Opt-in only: a member gets the newsletter after subscribing in their settings, and can unsubscribe there or with the link in every newsletter (the platform's own link, which keeps them off later sends).
- The subscription is offered only while a platform is set up. Without one, issues can still be designed but not sent.
- Only the organisation has a newsletter; its managers (admins, moderators, representatives) design and send it. Chapters have none.
- Blocks: heading, text (paragraphs, plain text), image (with optional link), button, article (title, picture, start of the text and a link; only public, published articles show), divider, space. Emails cannot use the page blocks, because mail apps ignore most styling.
- The builder shows the email as subscribers will get it, updated as you edit. Images are uploaded when saving.
- Send asks first, naming how many subscribers it goes to, and only a saved issue can be sent. A background job runs every minute: it first passes new subscriptions and unsubscriptions to the platform, then hands each issue waiting to be sent to it as one campaign to the whole list.
- A sent issue can no longer be changed or deleted, only duplicated as a new draft.
- When the platform refuses, the issue shows "Not sent" with the platform's message, and an admin sends it again. It is never retried on its own, so nobody gets an issue twice.
- A subscription change the platform refused is retried on the next run.

## Platforms
- Brevo is built in; a module can add another platform, and the deployment picks one.

## Decisions
- 2026-12: a newsletter tool in the core admin, designed with blocks and sent through a bulk-mail platform's API (Brevo first), not as transactional mail; modules can add other platforms (Konrad, #40).
- 2026-12: one list for the whole organisation, members only (no guest sign-up form).
- **Open:** someone who unsubscribes through the platform's link still shows as subscribed on the site until they change it there (no feedback from the platform yet).
- **Open:** a changed email address or a deleted account is not passed on to the platform.
- **Open:** chapter newsletters, guest sign-up and a test send to yourself.
