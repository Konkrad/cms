import { $, component$ } from "@qwik.dev/core";
import { t } from "~/contracts/i18n";

function toICalDateString(date: Date): string {
	return `${date.toISOString().replace(/[-:]/g, "").split(".")[0]}Z`;
}

function escapeICalText(text: string): string {
	return text
		.replace(/\\/g, "\\\\")
		.replace(/;/g, ";")
		.replace(/,/g, "\\,")
		.replace(/\n/g, "\\n");
}

/** Downloads an .ics file for one event, made in the browser from what the page shows. */
export const AddToCalendar = component$<{
	title: string;
	startDate: string;
	endDate: string;
	location?: string;
	description?: string;
	/** The event's canonical page (a path from the loader). */
	url: string;
	class?: string;
}>((props) => {
	const download = $(() => {
		const dtStart = toICalDateString(new Date(props.startDate));
		const dtEnd = toICalDateString(new Date(props.endDate));
		const lines = [
			"BEGIN:VCALENDAR",
			"VERSION:2.0",
			"PRODID:-//CMS//Events//EN",
			"CALSCALE:GREGORIAN",
			"METHOD:PUBLISH",
			"BEGIN:VEVENT",
			`UID:${dtStart}-${dtEnd}@event`,
			`DTSTAMP:${toICalDateString(new Date())}`,
			`DTSTART:${dtStart}`,
			`DTEND:${dtEnd}`,
			`SUMMARY:${escapeICalText(props.title)}`,
			...(props.location ? [`LOCATION:${escapeICalText(props.location)}`] : []),
			...(props.description
				? [`DESCRIPTION:${escapeICalText(props.description)}`]
				: []),
			`URL:${new URL(props.url, window.location.origin).toString()}`,
			"END:VEVENT",
			"END:VCALENDAR",
		];
		const blob = new Blob([lines.join("\r\n")], {
			type: "text/calendar;charset=utf-8",
		});
		const href = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = href;
		anchor.download = `${props.title.replace(/[^a-zA-Z0-9_-]/g, "_")}.ics`;
		document.body.appendChild(anchor);
		anchor.click();
		document.body.removeChild(anchor);
		URL.revokeObjectURL(href);
	});

	return (
		<button
			type="button"
			onClick$={download}
			class={`inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline cursor-pointer ${props.class ?? ""}`}
		>
			<svg
				aria-hidden="true"
				viewBox="0 0 24 24"
				class="w-4 h-4"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
			>
				<path d="M12 11v6m-3-3h6M8 7V3m8 4V3M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
			</svg>
			{t("theme.addToCalendar.addToCalendar")}
		</button>
	);
});
