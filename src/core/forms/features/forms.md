---
status: shipped
code:
  - src/core/forms/forms.service.ts
  - src/core/forms/forms-api.ts
  - src/core/forms/purposes.ts
  - src/core/forms/answers.ts
  - src/routes/api/forms/[id]/submit/index.ts
tags: [foundation, forms]
---
# Forms

Questionnaires built in the admin area with a visual form builder. They serve two purposes: **surveys** people fill in on the site, and **workflow forms** that a feature asks at a certain step.

```mermaid
flowchart TD
    F["Form<br/>(belongs to a scope)"] --> S["Survey<br/>own page, survey block"]
    F --> W["Workflow form<br/>(assigned to a purpose)"]
    W --> O["Onboarding survey<br/>(new accounts)"]
    W --> P["Event proposal<br/>(when submitting an event)"]
    W --> D["Event debrief<br/>(after the event)"]
    W --> A["Event application<br/>(applying to an event)"]
```

## Rules
- **Which form is used for a purpose:** the one assigned at the nearest scope, going up the tree. A chapter can use its own proposal form, or inherit its region's or the site's.
- Some workflows let each item pick its own form of the purpose instead (an event's application form): any form of that purpose from the item's scope or above; the assigned one is the default.
- A form that has answers is **locked**: its questions can no longer change. Admins make an editable copy instead.
- Answers are checked on the server against the form's questions; free text is stored and shown as plain text.
- **Surveys:** a public survey can be answered without logging in, with an automatic anti-spam check; a private one needs a login. Each person answers once, unless the form allows changing answers.
- Workflow forms are only filled in inside their workflow (e.g. [[event-proposals]]), never on their own page.
- **Sign-up answers** (the onboarding survey) can be searched by a scope's managers to find members ([[search]]); other members never see or search them.

## Decisions
- One form system for surveys and workflows, so admins build every questionnaire the same way.
- Locking answered forms keeps every answer next to the exact question it answered.
