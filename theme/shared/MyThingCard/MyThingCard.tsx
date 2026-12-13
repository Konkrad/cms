import { component$ } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import { formatDate, t } from "~/contracts/i18n";
import type { MyThing, MyThingTone } from "~/contracts/notifications";

const TONES: Record<MyThingTone, string> = {
	neutral: "bg-bg-muted text-text-secondary",
	waiting: "bg-warning-bg text-warning",
	good: "bg-success-bg text-success",
	bad: "bg-error-bg text-error",
};

/**
 * One card of "My things": what it is, its status, the viewer's part in it, what waits for them
 * (highlighted) and the latest update about it.
 */
export const MyThingCard = component$<{ thing: MyThing }>(({ thing }) => (
	<article
		class={`rounded-lg border bg-white p-4 ${
			thing.action?.overdue
				? "border-warning-border"
				: thing.action
					? "border-primary/40"
					: "border-border"
		}`}
		data-testid="my-thing"
		data-ref={thing.ref}
	>
		<div class="flex items-start justify-between gap-3">
			<div class="min-w-0">
				<p class="text-xs font-medium uppercase tracking-wide text-text-muted">
					{thing.kind}
					{thing.date && <> · {formatDate(thing.date)}</>}
				</p>
				<Link
					href={thing.href}
					class="mt-0.5 block font-semibold text-text-heading hover:text-primary"
				>
					{thing.title}
				</Link>
				{thing.facts.length > 0 && (
					<p class="mt-1 text-sm text-text-secondary">
						{thing.facts.join(" · ")}
					</p>
				)}
			</div>
			{thing.status && (
				<span
					class={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[thing.tone]}`}
					data-testid="my-thing-status"
				>
					{thing.status}
				</span>
			)}
		</div>

		{thing.action && (
			<Link
				href={thing.action.href}
				class={`mt-3 flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm font-medium ${
					thing.action.overdue
						? "bg-warning-bg text-warning"
						: "bg-primary/10 text-primary"
				}`}
				data-testid="my-thing-action"
				data-overdue={thing.action.overdue ? "true" : undefined}
			>
				<span>{thing.action.label}</span>
				{thing.action.overdue && (
					<span class="shrink-0 text-xs font-semibold uppercase">
						{t("theme.home.overdue")}
					</span>
				)}
			</Link>
		)}

		{(thing.update || thing.extraLink) && (
			<div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
				{thing.update ? (
					<a
						href={thing.update.href}
						class="flex items-center gap-2 text-text-secondary hover:text-primary"
						data-testid="my-thing-update"
						data-unread={thing.update.unread ? "true" : undefined}
					>
						{thing.update.unread && (
							<span
								aria-hidden="true"
								class="h-2 w-2 rounded-full bg-primary"
							/>
						)}
						<span class={thing.update.unread ? "font-medium text-text" : ""}>
							{thing.update.text}
						</span>
						<span class="text-xs text-text-muted">
							{formatDate(thing.update.createdAt)}
						</span>
					</a>
				) : (
					<span />
				)}
				{thing.extraLink && (
					<Link
						href={thing.extraLink.href}
						class="text-primary hover:underline"
					>
						{thing.extraLink.label}
					</Link>
				)}
			</div>
		)}
	</article>
));
