---
status: shipped
code:
  - src/core/forms/forms.service.ts
  - src/core/forms/forms-api.ts
  - src/core/forms/purposes.ts
  - src/core/forms/answers.ts
  - src/routes/api/forms/[id]/submit/index.ts
  - src/routes/admin/[scope]/forms/index.tsx
  - src/routes/admin/[scope]/forms/[id]/edit/index.tsx
  - src/core/forms/FormRenderer.tsx
tags: [foundation, forms]
---
# Forms

Questionnaires built in the admin area with a visual form builder. They serve two purposes: **surveys** people fill in on the site, and **workflow forms** that a feature asks at a certain step.

```mermaid
flowchart TD
    F["Form"] --> S["Survey<br/>(any scope)<br/>own page, survey block"]
    F --> W["Workflow form<br/>(one per workflow,<br/>for the whole organisation)"]
    W -->|"empty"| X["step skipped"]
    W -->|"has questions"| Y["asked at its step"]
    Y --> O["Onboarding survey, event proposal,<br/>event debrief, event application"]
    S -.->|"picked by one event"| A["Event application<br/>of that event"]
```

## Rules
- **Every workflow has exactly one form for the whole organisation.** It exists from the start, empty, titled after what it is for. While it has no questions the workflow skips that step; as soon as it has questions they are asked.
- A new form is always a survey; nobody picks a purpose when creating one. Workflow forms are only ever the ones made for their workflow.
- A survey belongs to the organisation or a chapter, which makes it in its own admin; it can be used there and in every chapter below (never in a sibling or above).
- An event that takes applications asks the organisation's application form by default, or a survey of its scope or above that the organiser picks for that event.
- A form that has answers is **locked**: its questions can no longer change. For a survey, admins make an editable copy instead; workflow forms are never copied, so each workflow keeps its one form.
- Answers are checked on the server against the form's questions; free text is stored and shown as plain text.
- **Surveys:** a public survey can be answered without logging in, with an automatic anti-spam check; a private one needs a login. Each person answers once, unless the form allows changing answers.
- The forms page of the organisation lists the **workflow forms** first, each marked **In use** or **Empty: skipped**, then the **surveys**. A chapter's forms page lists only its surveys. The title says what a workflow form is for, so the technical purpose is never shown.
- Workflow forms are only filled in inside their workflow (e.g. [[event-proposals]]), never on their own page; the onboarding answers are given at sign-up and changed in the person's settings ([[profile-fields]]). So only surveys have an address, and only surveys are asked for one.
- Questions can carry **profile marks** (a key and who may see the value); they only count on the onboarding form ([[profile-fields]]). A locked form may still change its marks, not its questions.
- Questions can sit in **repeating groups** (e.g. several universities); each entry is checked like a small form.

## Decisions
- One form system for surveys and workflows, so admins build every questionnaire the same way.
- 2026-12: workflow forms and surveys are listed apart, the separate list of pickers for the form each workflow uses gave way to In use / Use on the forms themselves, and a form's use can no longer be changed after creating it, because workflow forms always exist and their titles already say what they are for.
- 2026-12: workflow forms can no longer be duplicated; the copies made before were deleted.
- 2026-12: one workflow form per workflow for the whole organisation instead of a form per chapter, created empty and skipped while empty, so nobody has to pick or assign one; the purpose is no longer asked when creating a form. A single event may still pick its own application form, since a few events want their own questions.
- 2026-12: forms stay in every chapter's admin (unlike pages, deals and jobs): a chapter makes its own surveys, e.g. its own application questions for an event, without asking the organisation, and they reach only that chapter and the chapters below it.
- 2026-12: workflow forms have no public page and no address of their own; the onboarding answers moved into the person's settings (#147).
- **Open:** how a locked workflow form (the onboarding survey, answered by every member) gets new questions now that it cannot be copied (its marks can change).
- Locking answered forms keeps every answer next to the exact question it answered.
