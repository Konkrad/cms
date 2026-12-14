---
name: add-module
description: Use when creating a new feature module under src/modules/, or changing an existing module's manifest, pages, admin sections, actions, schema, blocks, slots, settings, seed, uploads, sitemap, payments, or its registration in src/core/registry, modules.config.ts and CMS_MODULES. Also when a module needs something from core or hits the modules import boundary.
---

# Feature modules

Jobs (`src/modules/jobs/`) is the worked example throughout. Modules: deals, elections, events, jobs, qualifications, social-web.

## Use core, don't build your own

Before adding a table, status column or workflow, check whether core already does it. Modules that built their own (job approval, election and qualification decisions) had to be moved back onto core.

| You need | Use (from `~/core`) |
|---|---|
| Approval before something goes live or counts (a listing, an application, a claim) | `reviews` + manifest `reviews` (choose `required` and `deciders`); never a pending/approved status with your own approve buttons |
| A questionnaire admins can edit | `forms` + manifest `forms` purposes |
| Something a person answers or agrees to once (consent, preference) | `defineRequirement` + manifest `requirements` |
| Email or Telegram | `defineNotification` + `notify` |
| Tell a person something happened to their thing (also on the site) | `notify` with a `site` line (its update shows on the thing's card and in "Updates" on their home); never a notifications table of your own |
| Show a person their own things (what they organise, bought, posted, applied for) | manifest `userThings` (cards on their personal home); never a "My …" page or profile section of your own |
| Remind a person of something they still have to do | manifest `userTodos` (on the matching card, count on the user menu); for managers of a scope `adminTodos` (admin Overview) |
| Recurring work, or work retried until it succeeds | manifest `schedules`; review/payment handlers |
| Taking money | `payments` + manifest `payments` |
| News or updates about your items | `notes` / `articles` with a subject |
| Labels on a person's profile | badges (`badgesService`) |
| Who may see an item | scope + visibility (`scopeContentFilter`, `canViewScope`) |
| Links to your items | manifest `refs`, `itemUrl`, stored `ref:` references |

## Layout

`src/modules/<id>/` holds only module folders (modules are first-party code under `src`, same license as core; `theme/` and the site config `modules.config.ts` stay at the repo root). Typical files: `module.ts` (manifest via `defineModule`), `pages.ts` (`definePage` entries), `views.tsx` (client-safe view map), `actions.ts` (public `routeAction$`s), `schema.ts` (or `schema/` for many tables), `service.ts`, `public-<x>.ts` (public payload mapping, e.g. `toPublicJob`), `admin/` (`list.tsx` + `list-data.ts`, `edit.tsx` + `edit-data.ts`), optional `blocks.ts`, `use*.ts` composables, `notifications.ts` / `emails.ts` (notification definitions), `payments.ts`.

## Registration (one line each)

- `src/core/registry/manifests.ts`: import the module and add it to `allModules`.
- `src/core/registry/views.ts`: spread its views into `moduleViews` (client-safe: no server imports).
- `src/core/registry/actions.ts`: re-export its public `routeAction$`s. The catch-all does `export * from "../../core/registry/actions"`.
- `src/core/registry/schemas.ts`: `export *` its tables and add its default schema to `moduleSchemas`.
- `src/core/registry/blocks.ts`: only if it owns page-builder blocks (`moduleBlocks[id] = <module>Blocks` from a side-effect-free `blocks.ts`).
- `src/core/registry/slots.ts`: only if it contributes to slots (`moduleSlots[id] = <module>Slots` from its client-safe `slots.tsx`).
- `src/core/registry/settings.ts`: only if it has deployment settings (`moduleSettingsSchemas[id] = <module>Settings` from its pure `settings.ts`; src/env.ts imports this file).
- `modules.config.ts`: add the id to `active`. An id in `allModules` but not in `active` is inactive (pages 404 via `requireActiveModule`, its blocks and slots are hidden, admin/menu entries disappear; see "Inactive modules" below). `selectActive` throws on unknown or duplicate ids. `CMS_MODULES` (comma-separated, empty = none) replaces the list for one build or run without editing the file: `CMS_MODULES=jobs,events npm start`, `CMS_MODULES= npm run build.client`. It is resolved at build time (`cms:modules` Vite plugin replaces `src/core/registry/active-modules.ts`, which client code such as block and slot gating reads) and by `src/env.ts` (`env.ACTIVE_MODULES`); build and run with the same value (the production server refuses to start otherwise).
- Admin routes: add `src/routes/admin/[scope]/<id>/**` files that import the module's admin component + loader via RELATIVE paths and re-export its actions.
- New tables: follow the `database` skill (`npm run db:generate`, commit the migration). Add the id to the seeds if useful.
- Feature notes: an overview note `src/modules/<id>/features/<id>.md` listed in `FEATURES.md` (the coverage test fails without it); see the `feature-notes` skill.

## Manifest hooks (`ModuleDefinition` in `src/core/router/modules.ts`)

- `pages`: `definePage` entries, matched in order by the catch-all. Declare static paths before parameterised ones (`/jobs/new` before `/jobs/:id`).
- `routes: ["feed.xml", "social"]`: first segments of route files the module owns in `src/routes` (machine endpoints outside the catch-all: feeds, JSON documents). They are reserved as scope slugs and allowed by the route-folder unit test; each route file only delegates (via a RELATIVE import) to a module handler that calls `requireActiveModule(event, "<id>")` first, so it answers 404 while the module is inactive. Worked example: social-web (`src/routes/feed.xml`, `src/routes/social/**`, `src/routes/api/well-known/webfinger`).
- `feeds: [{ title, href, type }]`: feeds the module serves; the root layout adds `<link rel="alternate">` to every page's head and the theme footer links them (`FeedLinks` in `~/contracts/layout`).
- `admin: { sections: [{ path, label, group, order?, scopes? }] }`: admin nav entries. `group` places it in the top bar: `daily` (a link in the bar, events), `more`, `setup` or `system` (drop-downs); sorted by `order` within the group (core uses tens). Choose with the `admin-ui` skill. `scopes: "root"` (default) exists on the root scope's admin only (`/admin/root/<path>`); `"all"` in every scope's admin (events, jobs, deals, elections); a list of kinds (`["root", "region"]`, kinds from `SCOPE_KINDS` in `src/env.ts`, a unit test checks them) on scopes of those kinds. Elsewhere the `[scope]` layout and `requireModuleAdmin` answer 404. A section outside the root must limit data to the URL scope's subtree (`getSubtreeIds` in list loaders, `requireWithinScope(event, scope, item)` for every item id in loaders and actions) and create items with `scopeId: scope.id`.
- `menuLinks: [{ key, label, url, menu? }]`: links offered for the site menus, or with `menu: "user"` shown in the logged-in user's navigation menu (events: "My tickets").
- `blocks`: page-builder block types the module owns (hidden while inactive); must match `src/core/registry/blocks.ts` (a unit test checks it).
- `sitemap: () => SitemapEntry[]`: public URLs for `/sitemap.xml`; omit for login-gated modules. Server-only.
- `schema`: the module's `schema.ts` default export (`defineModuleSchema`); the same object is listed in `src/core/registry/schemas.ts` for drizzle-kit (a unit test checks both match).
- `settings`: deployment settings as a zod object in a pure `settings.ts` (zod only), keys mapped to env vars `<MODULE_ID>_<KEY>` (`social-web` + `updateInterval` = `SOCIAL_WEB_UPDATE_INTERVAL`). `src/env.ts` validates them at startup for ACTIVE modules only (invalid → the server refuses to start; an inactive module's are neither required nor checked). Read them with `moduleSettings("<id>")` from `~/core` (typed from the schema; throws while the module is inactive). Never `process.env`. Document them in `.env.example`. Worked example: social-web.
- `adminTodos: async ({ scopeId, subtreeIds, adminBase }) => AdminTodo[]`: entries for the "To do" list on a scope's admin Overview (`{ id: "<module>.<name>", label, action, href }`, rendered by core like the review count; the id is also the test id `overview-todo-<id>`). Return only what lies in `subtreeIds`, link into `adminBase`; lazy-import the code like handlers. Worked example: events (overdue debriefs, `debrief.ts`).
- `userThings: async (user) => Card[]`: the person's own things as cards on their personal home (`/profile`, "My things"): `{ ref: "<module>:<type>:<id>", kind, title, href, date, when: "current" | "past", status, tone: "neutral" | "waiting" | "good" | "bad", facts: string[], extraLink? }` (`MyThing` without `action`/`update`, `~/contracts/notifications`). One card per thing (merge the person's roles in it: organiser, attendee, ticket holder, applicant), `ref` exactly as your `userTodos` and `site` lines use it: core puts the matching to-do (`action`) and the latest update (`update`) on the card, sorts (needs action, current, past), filters and pages. Owners link to where they manage it (admin page, edit page), others to the item's page. Only loaded on the home, so one query per source is fine; lazy-import the code. Worked examples: events (`things.ts`), jobs (`things.ts`). Use this instead of a `profile.sections` slot for anything that is "the person's own thing".
- Personal pages: a `menuLinks` entry with `menu: "user"` (events: "My tickets", `/profile/tickets`) is also a tab of the person's own pages; render such a page inside `ProfileFrame` (`~theme/routes/profile/ProfileFrame`, data from `profileFrame(user)`, title = the tab's label), like `src/routes/profile/tickets/index.tsx`.
- `userTodos: async (user) => PersonalTodo[]`: what waits for the person as the owner or organiser of something, shown on the matching card of their personal home (by `ref`) and counted on the user menu (`{ id: "<module>.<name>:<item id>", label, href, overdue?, ref? }`, type from `~/contracts/notifications`). Computed on every page load of a logged-in user: a few cheap queries, never a stored list; return only what is still open so done tasks disappear by themselves. Lazy-import the code. Core adds the reviews the person can decide itself; don't repeat those. Worked example: events (`todos.ts`: drafts to submit, applications to decide, debriefs). Feature note: `personal-home`.
- `statistics: [{ id: "<module>.<name>", title: () => t(...), count: (userIds) => service.countX(userIds) }]`: a breakdown of people for the statistics pages (who came to an event, a scope's members), e.g. qualifications' "by qualification". Return every group with its label and count, zeros included, in display order (a service method does the counting); core hides small groups (`peopleBreakdowns` in `~/core`) and renders them. Only active modules' breakdowns are shown.
- `slots: ["profile.sections", …]`: screens the module does not own where it adds a component (names and props in `~/contracts/slots`): `profile.sections` (the personal home, below the cards; prefer `userThings`), `profile.settings` (the settings page, private area: optional requirements via `requirements.settings(user, ids)` + `RequirementStep` bound to `useSubmitRequirement`), `userPage.sections` (`/users/<id>`, `{ userId }`), `scopePage.sections` (scope home page, `{ scopeId }`), `admin.overview.widgets` and `admin.statistics.sections` (the scope's statistics page; both `{ scopeId, adminBase }`; build it from `StatTile` / `StatBars` / `DemographicsBars` in `~/core/ui` and count people with `statisticsService` from `~/core`, which hides small groups). Like `blocks`, the manifest lists names and the components live in the module's client-safe `slots.tsx` (`export const <module>Slots: SlotComponents = { "profile.sections": MyEvents }`), registered in `src/core/registry/slots.ts`. Core renders them with `<ModuleSlot name props />` (projected into the theme view's named `<Slot>`), active modules only, in module order. A slot component loads its data with a `server$()` composable (`useX.ts`) that authorizes first (`requireModuleAuth(this as RequestEventCommon, "<id>")`, `requireModuleAdmin`), runs `assertNoPrivateFields` and returns only what the viewer may see; render through theme components. Worked example: events (`slots.tsx`, `useEventsSlots.ts`, `slot-data.ts`).
- `seed: async (ctx) => (await import("./seed")).seedX(ctx)`: demo data (`ctx.mode === "demo"`, `npm run db:seed`) and e2e fixtures (`"test"`, `npm run db:seed:test`), run after core for ACTIVE modules (`SeedContext` from `~/core`: `db`, `sqlite`, `schema` (all tables), `rootScopeId`, `imageKeys`, `uploadPublicObject`; `seedPeople(ctx)` finds admin/host/user1–10 and scopes by slug; `ensureWorkflowForm` fills the organisation's form of a purpose). Lazy import: seed code uses dev dependencies (faker). Write only your own rows, plus demo pages/menu items/notes about your items.
- `uploads: [{ prefix: "public/<id>/", minRole }]`: S3 prefixes the module uploads to through `/api/images` (`public/<id>/…` or `private/<id>/…`, trailing slash). The uploader needs `minRole` on the admin page's scope (`ImageUploader` sends the URL's `[scope]`); only active modules' prefixes are accepted. See the `images` skill.
- A scope with rows in any table that references `scopes` (yours included, active or not) cannot be deleted (`scopesService.countContent`, found by foreign key): reference `scopes.id` with `onDelete: "cascade"` and nothing else is needed.
- `payments: { [kind]: { onPaid, onFailed, onExpired, onRefunded, onRenewed, onPaymentFailed, onCanceled } }` (all optional, spec 4.7): named handlers core calls with `(payment: PaymentInfo, { now })` once per status change of a payment your module created, retried until they succeed (failures in `/admin/root/notifications`), also while the module is inactive; make them idempotent and independent of your UI. Create a payment in your action after auth and validation: store your own pending record first, compute the lines from your DB prices (minor units, never from the request) and call `const { id, url } = await payments.create({ module: "<id>" }, { kind, refId: record.id, userId, mode: "payment" | "subscription", lines: [{ label, amount, quantity }], successPath, cancelPath, subjectRef: itemRef(...) })`, then redirect the browser to `url`. Core appends `payment=<id>` to both paths; on the return page show `payments.statusForOwner(id, user.id)` (the redirect proves nothing; results arrive only by the provider's webhook). Check `payments.enabled()` first and offer a free flow without a provider (`create` throws `PaymentsDisabledError`). Core sends the generic receipt (`payments.receipt`); send only domain mail yourself. Worked example: events (`services/ticket-checkout.ts`, `payments.ts`, `public-checkout.ts`).
- `notifications: NotificationDefinition[]`: what the module sends (see Notifications below). Resolved from every registered module, so rows queued before a module was deactivated are still sent.
- `forms: [{ purpose: "<id>.<name>", label }]`: workflows that ask a form. Core creates one empty form per purpose for the whole organisation (listed under Workflow forms in the root's Forms admin, titled with `label`); while it has no questions the step is skipped. Read it with `forms.active(purpose)` (null while empty) (`{ id, title, description, schema, questions } | null`), render `questions` with `<FormRenderer questions errors />` (`~/core/ui`, fields named `answers.<question>`; zod `answers: z.record(z.string(), z.union([z.string(), z.array(z.string())])).optional()`), store with `forms.submit({ userId }, formId, { subjectRef, answers })` (validated on the server, throws `FormAnswerError` with `fieldErrors`; plain text). `forms.hasResult(ref, purpose)`; `forms.resultsFor({ userId }, ref)` for the item's admin page (managers of its scope only, else `FormAccessError`).
- `reviews: { [type]: { required?, deciders?, locate?, itemDeciders?, ownEmails?, onApproved(ctx, decision), onRejected(ctx, decision) } }`: the site's one approval flow (decided in core's Reviews queue). `required`: `"public-content"` (default: public items of authors below coordinator; content), `"unless-manager"` (unless the author manages the scope: jobs) or `"always"` (election applications, qualification claims). `deciders`: `"above"` (default: coordinators/admins above the item's scope; content) or `"scope-managers"` (admins, moderators, representatives of the item's scope or above: jobs, applications, claims). `locate(ids)` for item types that are not `refs` (no page: `{ id, scopeId, title }`). `itemDeciders(id)` returns people who may also decide that one item whatever their roles (event applications: the event's organisers); review requests go to them instead. `ownEmails: ["requested" | "approved" | "rejected", …]` lists the core emails you send yourself in your own words (jobs: `["approved"]`; event applications: all three; use `submit`'s returned `reviewId` and `decision.comment`). The handlers are called by name after a review of `<module>:<type>:<id>` is decided, retried until they succeed (also while the module is inactive), so make them idempotent; copy `decision.comment` to your item if its owner should see it there. Save a new item as a draft/pending, then `const { required } = await reviews.submit({ userId }, ref, { formId?, answers?, details? })` (`details`: labelled answers that are not a form); publish directly when `!required`. Worked examples: events (`review.ts`), jobs (`review.ts`, resubmits a rejected listing on edit), elections (`review.ts`, `locate` + `details`), qualifications (`review.ts`). `reviews.isRequired(ctx, ref)` asks first (events: keep the draft and show the proposal form), `reviews.statusOf(ref)` for your admin page (status + reviewer comment), `reviews.canReview(user, ref)` to let reviewers preview a hidden item, `reviews.listFor(viewer, refs)` + `reviews.decide(user, reviewId, { approve, comment })` to decide on your own admin page (same decision as the queue: events' Applications tab), `reviews.reviewersOf(ref, exceptUserId)` for follow-up notifications. `locate` in `refs` should return `visibility` (only public items are reviewed). Worked example: events (`review.ts`, `admin/review.tsx`). To announce an approved item with a note by its submitter, pass `announcesReviewId: decision.reviewId` to `notes.create` (no second review).
- `schedules: [{ id, every: "1d" | "15m" | ms, run({ now }) }]`: recurring jobs of active modules, run at most once per interval across restarts and instances, failures retried with backoff and listed in `/admin/root/notifications`. Keep runs idempotent (claim with a conditional update before notifying). Worked examples: events `debrief-requests` (`debrief.ts`), `badge-rules` (participation badges for events that have ended).
- `requirements: defineRequirement(…)[]` (spec 4.6): something a user must complete or agree to before an action, instead of a column on `users`. Id `<module id>.<name>`, `version` (bump to ask everyone again), `contexts` (`"event.checkout"`; `"global"` gates the whole site), `title`, `input` (zod from `"zod"`, required: the server validates every step with it; form values arrive as strings), `fields` (generic radio/select/text/textarea/checkbox, rendered by the theme) or a theme `view`, optional `isApplicable(user)`, `prepare(user, previous)` (own prefill), `save(user, input)` (side effects; returns the stored value, default the input). The page loader returns `await requirements.steps(user, context)` and the view renders them with `RequirementSteps` (`~theme/shared/RequirementStep/RequirementStep`) bound to core's single action `useSubmitRequirement` (`~/core/setup-actions`); never write a step action of your own. Your own action re-checks `(await requirements.pending(user, context)).length === 0` after auth. Only active modules' requirements apply. Stored values are private: read them for admins only through a named service method built on `requirementValuesByUser(ids, userIds)` and allow the fields in the leak check with a comment. Add the id and version to `scripts/seed-requirements.ts` (a unit test checks it). Worked example: events (`requirements.ts`, `public-checkout.ts`, `actions.ts`).
- `refs: { [type]: { label, path, locate, find?, search? } }`: item types other content may reference as `<module>:<type>:<id>` (spec 4.3). `path` is the item page within its scope (`"/events/:slug"`, `"/jobs/:id"`); `locate(ids)` returns `{ id, scopeId, slug?, title? }` for the items that still exist (left out = unavailable); `find(scopeId, param)` maps a URL parameter to an id (default: the param is the id); `search(query, limit)` feeds the admin link picker (public items only). Core builds every URL from the owning scope's path; references to an inactive module resolve to null.

## URLs and references

- Every item has one canonical URL under its owning scope: `<scope path><refs.path>`. A detail page `load` authorizes, checks visibility, then calls `requireCanonicalUrl(event, await itemUrl("<module>:<type>", item))` (plus a suffix for sub pages like `/checkout`), so the same page under another scope prefix (or the root, e.g. old `/events/<id>` links) answers 301.
- Never build item URLs by hand (`/events/${id}`): use `itemUrl(kind, item)`, `withItemUrls(kind, rows)` (adds `url`) and `scopeUrl(scope, "/jobs")` in loaders, composables, sitemaps and notification renderers; contracts carry `url` fields and the theme only renders them. `tests/unit/no-hand-built-item-links.spec.ts` fails otherwise (admin URLs from `adminBase` are fine).
- Never store internal URLs: store references (`refHref(itemRef("jobs", "job", id))` = `ref:jobs:job:<id>`) and resolve them when rendering (`resolveRef`, `resolveRefs`, `renderRichHtml` for stored rich text). Notification `data` keeps the reference and the renderer resolves it at send time (`src/modules/jobs/notifications.ts`). Rich text: run `internalLinksToRefs(html)` before `sanitizeRichHtml` on write (see `src/modules/jobs/service.ts`) and `renderRichHtml(body)` in the loader.
- Slugs: when a type's URL uses `:slug` (events), generate it on create with `slugify` + `uniqueSlug` (unique per scope) and give `find` a lookup by slug in the URL scope.

## Pages and actions

- Public pages are `definePage({ id, path, load(event, { params }) })` entries served by the catch-all `src/routes/[...path]`; the view for each page id comes from `views.tsx`. Page data is declared in `src/contracts/<module>.ts` (e.g. `JobsListData`) and the catch-all runs the leak check on it (`allowPrivateFields` on `definePage` to allow a field with a reason).
- Module `routeAction$`s and admin actions are re-exported from the route files via RELATIVE paths only (e.g. `../../modules/jobs/actions` from `src/routes/x/`). Qwik production-build footgun: the Rollup transform mis-resolves `~`/`~theme` aliased re-exports.
- Authorize as the first statement (before any `try`): `requireModuleAuth(event, "<id>")` for public actions/loaders (login + module active), `requireModuleAdmin(event, { module, section? })` for admin ones (the section rule comes from the manifest) (both from `~/core`). `requireModuleAdmin` is `requireScopeRole(event, ADMIN_ACCESS)` plus the scope rule and returns `{ user, scope, ancestors, isRoot, adminBase }`; build admin links from `adminBase` (or `adminUrl(scope.path, sub)`), never by hand.
- Scopes and access (all from `~/core`): `canViewScope(user, scopeId, "public" | "members" | "representatives")` for single items; listings take a `ContentFilter` from `scopeContentFilter(viewer, scope?)` or `requestContentFilter(event)` (viewer + URL scope prefix; pass `this` in `server$`) and apply `filter.where({ scopeId, visibility? })` (select builder) or `RAW: (t) => filter.where(t)` (relational queries); a table without a visibility column counts as public. `scopeSourceLabels` labels items of other scopes. Also `allowedVisibilities`, `isMember`, `listMembers`, `canManageScope`, `listManagedScopes`, `scopeLabels`, `getScope`/`getAncestors`/`getDescendants`/`getSubtreeIds`, `isWithinScope`/`requireWithinScope`. Never read the scope tables or compute inheritance yourself. Every content row has a NOT NULL `scopeId` (`scopes` from `~/core/schema`, `onDelete: "cascade"`; site-wide = the root); visibility columns use `VISIBILITIES` from `~/core/schema`. Details and the rest of the auth rules: CLAUDE.md Security. `tests/unit/action-auth.spec.ts` fails when an action does not start with its auth call.
- Validate with `zod$`, whitelist updatable columns, re-check ownership in both loader and action.

## Notes and articles about your items

Public notes and articles by authors below coordinator of their scope go through review (spec 4.9): `notes.create`/`articles.create` return `inReview`; show it (`ContentFormResult.inReview`).

A module needs no news/updates table: notes (short, no title or image) and articles (title, optional image, rich text) are core types and can have a subject, a reference to one of your items (`subjectType` = `<module>:<type>`, `subjectId` = the id; the type must be in your manifest's `refs`). Worked example: the events module's Updates tab (`public-event.ts`, `admin/updates.tsx`, `admin/updates-data.ts`).

```ts
import { articleFormSchema, articles, ContentInputError, noteFormSchema, notes, updatesFor } from "~/core";
import { ArticleForm, NoteForm } from "~/core/ui";

// item page loader, after the visibility check: both types merged newest first (StreamItemData[])
updates: await updatesFor("events:event", event.id, viewer),
// or one type: notes.forSubject(...) / articles.forSubject(...)

// admin actions (auth first): scope = the item's, subject = the item
await notes.create({ scopeId: item.scopeId, subjectType: "events:event", subjectId: item.id,
  body: data.body, visibility: data.visibility, authorId: user.id });          // zod$(noteFormSchema)
await articles.create({ scopeId: item.scopeId, subjectType: "events:event", subjectId: item.id,
  title: data.title, featuredImage: data.featuredImage || null, body: data.body,
  visibility: data.visibility, authorId: user.id });                          // zod$(articleFormSchema)
// Catch only ContentInputError (bad input) and show its message. adminUpdatesFor(type, id) lists
// both for the admin page; notes.delete(id, { subjectType, subjectId }) / articles.delete(...)
// delete only an item about that subject.
```

- The services check the scope, the author's visibility (`allowedVisibilities`), that the subject resolves (unknown or inactive module, missing item → `ContentInputError`), the note length (`NOTE_MAX_LENGTH`) and the article image key (`public/articles/…`), and sanitize the body. Never insert into `notes` or `articles` yourself.
- The theme renders `StreamItemData` with `StreamCard` / `StreamList` (`theme/shared/StreamList`), which pick `NoteCard` or `ArticleCard` by `type`.

## Notifications

Modules never pick a transport: no `sendEmail`, no Telegram client (neither is in `~/core`). Declare, then queue. Worked examples: `src/modules/jobs/notifications.ts` (optional), `src/modules/events/emails.ts` (required email + ops Telegram alert).

```ts
// src/modules/<id>/notifications.ts — listed in the manifest: notifications: [jobApprovedNotification]
export const jobApprovedNotification = defineNotification<{ jobId: string; jobTitle: string }>({
	id: "jobs.approved",            // "<module>.<name>", unique
	label: "Job approved",          // shown in the profile settings when optional
	channels: ["email"],            // "email" | "telegram"; one renderer per channel
	optional: true,                 // optional = users can mute it (profile toggle + unsubscribe link)
	render: {
		email: (data, ctx) => ({ subject: "…", react: createElement(JobApprovedEmail, { …, unsubscribeUrl: ctx.unsubscribeUrl }) }),
		// telegram: (data, ctx) => "plain text",
	},
});

// in an action / payment handler, after the change succeeded:
await notify("jobs.approved", { to: job.suggestedBy, data: { jobId: job.id, jobTitle: job.title } });
await notify("events.sale", { to: { channel: "telegram", target: "ops" }, data: { … } });
```

- `to`: user id(s), an ops target `{ channel, target }` (`telegram`/`ops` = TELEGRAM_CHANNEL_ID), or `{ emailWithoutAccount }` for a person without an account whose address someone typed on purpose (event team invitations; an address with an account goes to that user). Never a user's address: emails are looked up server-side from the user id.
- `data` must be JSON-serializable and is stored in `notification_outbox`; prefer ids and let the (async, server-side) renderer load the rest at send time. Attachments (`attachments` in the email result) are built in the renderer, never stored.
- Renderers get `ctx.recipient` (`userId`, `name`, `address`), `ctx.appUrl` and `ctx.unsubscribeUrl` (set for optional notifications to a user; pass it to the template so `EmailLayout` shows the footer link; the List-Unsubscribe headers are added by the email channel).
- **In-site copy ("Updates" on the profile).** Give every notification meant for people a `site: async (data) => ({ text, href } | null)` next to `render`. `notify` then also stores an update for each user recipient (also when they muted the email); the line and link are rendered when the profile lists it, so load the item by the ids in `data` and return null when it is gone (the entry is left out; never throw for a missing item). `href` is a site path: resolve references (`resolveRef`, `itemUrl`, `adminUrl`), never store a URL. Reuse the email subject key for `text` when it reads as a line. Ops-only notifications (Telegram team channel) have none. Opening an update (`/profile/updates/<id>`) marks it read and redirects to `href`. Worked examples: `src/modules/events/emails.ts`, `application-emails.ts`, `src/modules/jobs/notifications.ts`.
- Email templates live in `theme/emails/*` (props contract in `src/contracts/emails.ts`), imported via `~theme/emails/...`.
- `notify` only inserts rows (never sends inline) and throws on an unknown id or non-serializable data. Delivery, retries (exponential backoff, `NOTIFICATIONS_MAX_ATTEMPTS`) and failures are the worker's job; failed rows show up at `/admin/global/notifications`.
- Unit tests: `enqueueNotification(def, input)` and `processOutboxOnce({ resolve, channels })` with fake channels (see `tests/unit/notifications*.spec.ts`).

## UI strings and formatting (spec 4.8)

- Every user-facing string goes in `src/modules/<id>/i18n/en.json` and `de.json` (flat keys, namespace `<id>.*`, e.g. `"jobs.admin.list.noJobsYet"`), rendered with `t("<id>.<key>", { name })` from `~/core/ui` (components), `~/core` (server code: manifests, notifications, actions, services) or `~/core/i18n` (the light entry for plain `.ts` files the browser bundle also reaches, e.g. validation helpers a view imports: importing `~/core` there pulls server code such as better-sqlite3 into the browser). Placeholders are `{name}`; for counts use a plural pair `<key>_one` / `<key>_other` and pass `{ count }`. Map DB enum values to labels through keys; seed content is content, not UI.
- Register the catalog once in `src/core/registry/i18n.ts` (`catalogSources.modules[id] = { en, de }`). It is served only while the module is active. Manifest labels, block names, notification labels/subjects, requirement titles and zod messages (`.min(1, t("…"))`) use `t()` too; they are evaluated in the site locale.
- `de.json` must have exactly the keys of `en.json` with the same `{placeholders}`; `tests/unit/i18n-catalogs.spec.ts` fails otherwise, and when module code uses another namespace or a key that does not exist. JSX text in module components fails `tests/unit/no-hardcoded-jsx-text.spec.ts`.
- Dates, numbers and money: `formatDate(value, "date" | "dateLong" | "dateTime" | "time" | … | Intl options)`, `formatNumber`, `formatCurrency(amount, "EUR")`, `formatMoney(minorUnits, currency)` from `~/core/ui` / `~/core`; never `toLocale*`, date-fns display formats or `new Intl.*("en-US")`.
- Don't name a local variable `t` in a file that translates (shadowing).

## Server/client split

- Keep server-only loader logic in `*-data.ts` files imported only inside `routeLoader$` (e.g. `loadAdminJobs`), so it never reaches the client bundle. No server code (services, `db`, `~/core` server exports) in components or `views.tsx`; view maps are bundled for the browser.
- `~/core/seo` (`canonicalUrl`, `htmlToDescription`, `jsonLdScript(data)` for a `head`'s JSON-LD `scripts` entry, `<` escaped) and `~/core/ui` are client-safe; `~/core` is server+client but its server exports must only be referenced inside loaders/actions/`server$`. `~/core/setup-actions` is separate because importing a `routeAction$` needs the router runtime.

## Privacy

- Services return other users only as public shapes: relational queries use `with: { user: { columns: publicUserColumns } }` (selects use `publicUserSelect`), never `user: true` (`tests/unit/public-user-columns.spec.ts` fails on it). Map rows to public payloads with `toPublicUser` / module `toPublic*` functions; private fields only via explicitly named service methods. All exported from `~/core`.
- Leak check: `assertNoPrivateFields(value, { allow })` (`~/core`) wraps every admin `*-data.ts` result in the admin route: `routeLoader$(async (event) => assertNoPrivateFields(await loadX(event)))`. Allow a field only with a comment saying why.
- Loaders and `*-data.ts` files never use `db`; they call the module service.

## Schema

`schema.ts` exports its tables plus a default `defineModuleSchema({ tables, relations })` (from `~/core/schema`). `relations` is the module's relation part, including reverse relations on core tables (like `users.jobs`). `src/core/db/schema.ts` merges the parts through `src/core/registry/schemas.ts`, which must stay free of db connection/`~/env` imports because drizzle-kit loads it.

Layout rule, the same for every module: ONE `schema.ts` holding the tables, their types/insert schemas and the `defineModuleSchema` default export. Only a module with many tables (today: events) uses a `schema/` folder instead, with one file per table plus `schema/index.ts` (re-exports and the `defineModuleSchema` default export) and NO `schema.ts` beside it. `./schema` resolves to either form, so importers do not change when a module grows.

## Import boundary

Enforced by the `src/modules/**` override in `biome.json` (check with `npx biome lint src/modules`). Modules import only:
`~/core` (add exports to `src/core/index.ts` when a module needs more), `~/core/ui`, `~/core/i18n` (UI strings and formatters only), `~/core/schema`, `~/core/seo`, `~/core/setup-actions`, `~/contracts/*`, `~theme/*`, relative files in their own folder, and npm packages. Never `~/core/<area>/**` (areas, including the registry), `~/core-api`, `~/ui`, `~/components/**`, `~/env` or another module (`~/modules/**`).

## Inactive modules (spec 4.1)

With a module inactive (not in `modules.config.ts` / `CMS_MODULES`): its pages, route files, admin pages and API endpoints answer 404 (`requireActiveModule`, `requireModuleAuth`, `requireModuleAdmin`), and it adds no nav entries, menu links, blocks, slots, sitemap entries, schedules, requirements, form purposes, optional notification settings, i18n catalog, settings validation, upload prefixes or seed. Its tables and data stay untouched; its `payments` and `reviews` handlers are still called and its queued notifications still sent (resolved from `allModules`); references to its items resolve to unavailable. Never hard-code a module's link or count in core or the theme: use `menuLinks`, `slots` or `blocks`. `tests/unit/inactive-modules.spec.ts` checks the whole list with every module off; e2e specs of a module start with `requireModules("<id>")`.
