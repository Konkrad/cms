/**
 * Core → theme data contracts for the public event detail route (`/events/:id`, src/modules/events),
 * and for the events-block composables (`~/modules/events/useUpcomingEvents`, `usePastEvents`).
 */

import type { RequirementStepData } from "~/contracts/requirements";
import type { StreamItemData } from "~/contracts/stream";
import type { FormQuestion } from "~/core/forms/FormRenderer";
import type {
	useApplyToEvent,
	useUpdateParticipation,
} from "~/modules/events/actions";
import type { TeamRole } from "~/modules/events/schema/event-organizers";
import type { Event } from "~/modules/events/schema/events";
import type { ParticipationStatus } from "~/modules/events/schema/participation-status";
import type { Product } from "~/modules/events/schema/products";
import type { eventsService } from "~/modules/events/services/events";

/** Someone going to an event, as other visitors see them. */
export type EventParticipant = {
	id: string;
	name: string;
	familyName: string;
	/** Public thumbnail URL (never the private full-size picture). */
	profilePictureSmall: string | null;
	groupLabel: string | null;
	city: string | null;
	country: string | null;
	profileUrl: string;
};

/** Someone on an event's team (organiser, volunteer, speaker, crew), as visitors see them. */
export type EventTeamMember = {
	id: string;
	/** First name only for guests, full name for members (like the organizer). */
	displayName: string;
	role: TeamRole;
	/** Public thumbnail URL (never the private full-size picture). */
	avatarUrl: string | null;
	profileUrl: string;
};

/** The newest photos of a past event, for the people who came only (short-lived URLs). */
export type EventPhotoPreview = {
	photos: { id: string; url: string }[];
	total: number;
};

/**
 * Applying to an `application` event, as the viewer sees it: `open` (may apply: the questions
 * to answer), `closed` (deadline or start passed, never applied), or their own application's
 * state.
 */
export type EventApplicationData = {
	state: "open" | "closed" | "in_review" | "accepted" | "rejected";
	/** When applications close (the deadline, else the start). */
	closesAt: string;
	/** The application form's questions (empty without a form, or when not open). */
	questions: FormQuestion[];
};

/** Payload of `/events/:id` (declared, not derived: it shows the organizer and attendees). */
export type EventPageData =
	| (Pick<
			Event,
			| "id"
			| "title"
			| "body"
			| "startDate"
			| "endDate"
			| "locationType"
			| "address"
			| "city"
			| "country"
			| "latitude"
			| "longitude"
			| "signupType"
	  > & {
			/** The organiser's own sign-up page (`external` events only, an http(s) address). */
			externalUrl: string | null;
			/** Applying (`application` events only; null for guests and other events). */
			application: EventApplicationData | null;
			/**
			 * The viewer's OWN personal link to the online meeting (online and hybrid events,
			 * signed-up viewers only); null otherwise. The meeting address itself is never sent.
			 */
			joinUrl: string | null;
			/** Canonical URL under the owning scope, and its checkout and photos pages. */
			url: string;
			checkoutUrl: string;
			photosUrl: string;
			/** The viewer's own tickets (QR codes) page, when they hold a ticket for this event. */
			ticketsUrl: string | null;
			/** The organizer: first name only for guests, full name for members. */
			user: { id: string; displayName: string; profileUrl: string };
			/** The community the event belongs to (its owning scope): name and home page. */
			host: { name: string; url: string };
			salesStatus: Awaited<
				ReturnType<typeof eventsService.validateSalesPeriod>
			>;
			/** The viewer's own RSVP. */
			userParticipation: ParticipationStatus | null | undefined;
			products: Array<
				Pick<
					Product,
					| "id"
					| "name"
					| "price"
					| "maxQuantity"
					| "participantCapacity"
					| "features"
					| "imageKey"
					| "soldQuantity"
				>
			>;
			isFreeEvent: boolean;
			hasSingleProduct: boolean;
			activeSalesPeriod: boolean;
			futureSalesPeriod: boolean;
			pastSalesPeriod: boolean;
			soldOut: boolean;
			isEventPast: boolean;
			isEventFuture: boolean;
			hasAttended: boolean;
			hasUserTicket: boolean;
			isLoggedIn: boolean;
			participationSummary: {
				yes: number;
				no: number;
				maybe: number;
				total: number;
			};
			mapImageUrl: string | null;
			locationDisplay: string;
			participants: EventParticipant[];
			/** The team besides the creator (speakers, volunteers, crew, organisers). */
			team: EventTeamMember[];
			/** Photos of a past event for a viewer who came; null for everyone else. */
			photoPreview: EventPhotoPreview | null;
			image1: string | null;
			image2: string | null;
			/** Notes and articles about the event (announcement, updates, recap) the viewer may see, newest first. */
			updates: StreamItemData[];
			/** Steps the viewer must complete before registering (their OWN data only). */
			requirements: RequirementStepData[];
	  })
	| null;

export type EventViewData = EventPageData;
export type UpdateParticipationAction = ReturnType<
	typeof useUpdateParticipation
>;
export type ApplyToEventAction = ReturnType<typeof useApplyToEvent>;
export type { SubmitRequirementAction } from "~/contracts/requirements";

/** Event shape returned by the events-block composables — `image1` resolved to a public URL. */
/** An event in the listing blocks; never the meeting address (people join with personal links). */
export type BlockEvent = Omit<Event, "image1" | "onlineUrl"> & {
	image1: string | null;
	/** Canonical URL under the owning scope. */
	url: string;
};

export type EventsPage = { events: BlockEvent[]; nextCursor: string | null };

/**
 * The personal join page (`/events/join/<token>`) when it does not lead to the meeting straight
 * away: too early, over, no longer signed up, or an unknown link.
 */
export type EventJoinData =
	| { state: "invalid" }
	| {
			state: "notOpen" | "ended" | "notSignedUp" | "noMeeting";
			title: string;
			/** The event page. */
			url: string;
			/** When the link starts to work (15 minutes before the start). */
			opensAt: string;
			startDate: string;
	  };
