import { component$ } from "@qwik.dev/core";
import { type DocumentHeadValue, useLocation } from "@qwik.dev/router";
import type { CheckoutData } from "~/contracts/checkout";
import type { EventPhotosPageData } from "~/contracts/event-photos";
import type {
	EventJoinData,
	EventTeamInviteData,
	EventViewData,
} from "~/contracts/events";
import type { PageViews } from "~/core";
import { canonicalUrl, htmlToDescription, jsonLdScript } from "~/core/seo";
import { useSubmitRequirement } from "~/core/setup-actions";
import { t } from "~/core/ui";
import { CheckoutView } from "~theme/routes/events/CheckoutView";
import { EventJoinView } from "~theme/routes/events/EventJoinView";
import { EventPhotosView } from "~theme/routes/events/EventPhotosView";
import { EventTeamInviteView } from "~theme/routes/events/EventTeamInviteView";
import { EventView } from "~theme/routes/events/EventView";
import {
	useAcceptTeamInvite,
	useApplyToEvent,
	useCreateCheckoutSession,
	useGenerateSecureUrl,
	useUpdateParticipation,
} from "./actions";

const EventPage = component$<{ data: EventViewData }>(({ data }) => {
	const updateParticipation = useUpdateParticipation();
	const submitRequirement = useSubmitRequirement();
	const applyToEvent = useApplyToEvent();
	return (
		<EventView
			event={data}
			updateParticipation={updateParticipation}
			submitRequirement={submitRequirement}
			applyToEvent={applyToEvent}
		/>
	);
});

const CheckoutPage = component$<{ data: CheckoutData }>(({ data }) => {
	const createCheckoutSession = useCreateCheckoutSession();
	const submitRequirement = useSubmitRequirement();
	return (
		<CheckoutView
			data={data}
			createCheckoutSession={createCheckoutSession}
			submitRequirement={submitRequirement}
		/>
	);
});

const PhotosPage = component$<{ data: EventPhotosPageData }>(({ data }) => {
	const generateUrlAction = useGenerateSecureUrl();
	return (
		<EventPhotosView
			event={data.event}
			photos={data.photos}
			generateUrlAction={generateUrlAction}
		/>
	);
});

const JoinPage = component$<{ data: EventJoinData }>(({ data }) => (
	<EventJoinView data={data} />
));

const TeamInvitePage = component$<{ data: EventTeamInviteData }>(({ data }) => {
	const accept = useAcceptTeamInvite();
	// The link's token is the last part of the address.
	const token = useLocation().url.pathname.split("/").filter(Boolean).pop();
	return (
		<EventTeamInviteView data={data} accept={accept} token={token ?? ""} />
	);
});

function eventHead(data: EventViewData, url: URL): DocumentHeadValue {
	if (!data) {
		return { title: t("events.views.eventNotFound") };
	}
	const event = data;
	const canonical = canonicalUrl(url.pathname, url.origin);
	const description =
		htmlToDescription(event.body) ||
		t("events.views.event", { title: event.title });

	return {
		title: `${event.title} - Event`,
		meta: [
			{ name: "description", content: description },
			{ property: "og:type", content: "event" },
			{ property: "og:title", content: event.title },
			{ property: "og:description", content: description },
			{ property: "og:url", content: canonical },
			...(event.image1
				? [{ property: "og:image", content: event.image1 }]
				: []),
		],
		links: [{ rel: "canonical", href: canonical }],
		scripts: [
			jsonLdScript({
				"@context": "https://schema.org",
				"@type": "Event",
				name: event.title,
				startDate: event.startDate,
				endDate: event.endDate,
				eventAttendanceMode:
					event.locationType === "online"
						? "https://schema.org/OnlineEventAttendanceMode"
						: "https://schema.org/OfflineEventAttendanceMode",
				location:
					event.locationType === "online"
						? {
								"@type": "VirtualLocation",
								url: canonical,
							}
						: {
								"@type": "Place",
								name: event.locationDisplay || event.title,
								address: event.address ?? event.locationDisplay ?? undefined,
							},
				image: event.image1 ?? undefined,
				description,
			}),
		],
	};
}

export const eventsViews: PageViews = {
	"events.detail": {
		view: EventPage,
		head: (data, url) => eventHead(data as EventViewData, url),
	},
	"events.checkout": { view: CheckoutPage },
	"events.join": {
		view: JoinPage,
		head: (data) => {
			const join = data as EventJoinData;
			return {
				title:
					join.state === "invalid"
						? t("events.views.joinLink")
						: t("events.views.joinTitle", { title: join.title }),
				// A personal link: never indexed.
				meta: [{ name: "robots", content: "noindex" }],
			};
		},
	},
	"events.teamInvite": {
		view: TeamInvitePage,
		head: () => ({
			title: t("events.views.teamInvite"),
			// A personal link: never indexed.
			meta: [{ name: "robots", content: "noindex" }],
		}),
	},
	"events.photos": {
		view: PhotosPage,
		head: (data) => {
			const { event } = data as EventPhotosPageData;
			return {
				title: t("events.views.photos", { title: event.title }),
				meta: [
					{
						name: "description",
						content: t("events.views.viewPhotosFromEvent", {
							title: event.title,
						}),
					},
				],
			};
		},
	},
};
