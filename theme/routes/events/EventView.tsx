import { $, component$, useSignal } from "@qwik.dev/core";
import { Form, Link } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button";
import type {
	ApplyToEventAction,
	EventViewData,
	SubmitRequirementAction,
	UpdateParticipationAction,
} from "~/contracts/events";
import { formatCurrency, t } from "~/contracts/i18n";
import { EventDateTile } from "~theme/blocks/FeatureBlock/EventDateTile";
import { FeatureGrid } from "~theme/blocks/FeatureBlock/FeatureGrid";
import { ImageTile } from "~theme/blocks/FeatureBlock/ImageTile";
import { LocationTile } from "~theme/blocks/FeatureBlock/LocationTile";
import { ParticipantsTile } from "~theme/blocks/FeatureBlock/ParticipantsTile";
import { ParticipantsModal } from "~theme/shared/ParticipantsModal";
import { ParticipationToggle } from "~theme/shared/ParticipationToggle/ParticipationToggle";
import { RequirementSteps } from "~theme/shared/RequirementStep/RequirementStep";
import { StreamCard } from "~theme/shared/StreamList/StreamList";
import { EventSignupBox } from "./EventSignupBox";

/** Themed view for the public event detail route (`/events/[id]`). */
export const EventView = component$<{
	event: EventViewData;
	updateParticipation: UpdateParticipationAction;
	submitRequirement: SubmitRequirementAction;
	applyToEvent: ApplyToEventAction;
}>(
	({
		event: eventData,
		updateParticipation,
		submitRequirement,
		applyToEvent,
	}) => {
		if (!eventData) {
			return (
				<div class="max-w-4xl mx-auto px-4 py-16 text-center">
					<h1 class="text-4xl font-bold text-text-heading mb-4">
						{t("theme.event.eventNotFound")}
					</h1>
					<p class="text-text-secondary mb-8">
						{t("theme.event.theEventYouReLooking")}
					</p>
					<Link
						href="/events"
						class="text-primary hover:text-primary font-medium"
					>
						{t("theme.event.backToEvents")}
					</Link>
				</div>
			);
		}

		const event = eventData;
		const startDate = new Date(event.startDate);
		const endDate = new Date(event.endDate);

		const hasProducts = event.products.length > 0;
		// External and application events sign up their own way (EventSignupBox).
		const standard = event.signupType === "standard";

		const showFreeRSVP =
			standard &&
			!event.isEventPast &&
			hasProducts &&
			event.isFreeEvent &&
			event.hasSingleProduct &&
			event.activeSalesPeriod &&
			!event.soldOut;

		const showWaitlist =
			standard &&
			!event.isEventPast &&
			event.isEventFuture &&
			(!event.activeSalesPeriod || !hasProducts) &&
			!event.soldOut;

		const showBuyTickets =
			!event.isEventPast &&
			hasProducts &&
			event.activeSalesPeriod &&
			!event.soldOut &&
			(!event.isFreeEvent || !event.hasSingleProduct);

		const showSalesClosed =
			!event.isEventPast &&
			hasProducts &&
			event.pastSalesPeriod &&
			!event.activeSalesPeriod &&
			event.isEventFuture;

		const participantCount =
			event.participationSummary.yes + event.participationSummary.maybe;

		const mapImage =
			event.locationType === "online"
				? "/online.png"
				: (event.mapImageUrl ?? "https://picsum.photos/600/600?grayscale");

		const showParticipantsModal = useSignal(false);
		const optimisticParticipationStatus = useSignal<
			"yes" | "no" | "maybe" | null
		>(null);

		const effectiveParticipationStatus =
			optimisticParticipationStatus.value ??
			event.userParticipation?.status ??
			null;

		return (
			<div class="min-h-screen bg-white">
				<div class="max-w-[1290px] mx-auto px-4 py-12">
					{/* ── RSVP feedback (top of the page, so it is seen without scrolling) ── */}
					{updateParticipation.value &&
						"message" in updateParticipation.value && (
							<div class="max-w-xl mx-auto mb-8 p-3 bg-error-bg border border-error-border rounded-lg text-error text-center text-sm">
								{updateParticipation.value.message}
							</div>
						)}

					{/* RSVP confirmation messages */}
					{effectiveParticipationStatus === "yes" && showFreeRSVP && (
						<div class="max-w-xl mx-auto mb-8 p-3 bg-success-bg border border-success-border rounded-lg text-success text-center text-sm">
							{t("theme.event.youReAttendingYourFree")}
						</div>
					)}
					{effectiveParticipationStatus === "maybe" && showWaitlist && (
						<div class="max-w-xl mx-auto mb-8 p-3 bg-info-bg border border-info-border rounded-lg text-primary text-center text-sm">
							{t("theme.event.youReOnTheWaitlist")}
						</div>
					)}

					{/* ── Title ── */}
					<h1 class="font-['Rubik',sans-serif] font-bold text-[48px] md:text-[64px] leading-[1.1] text-center text-black mb-8">
						{event.title}
					</h1>

					{/* ── Description ── */}
					{event.body && (
						<div
							class="prose max-w-3xl mx-auto text-center text-text-secondary text-base leading-relaxed mb-10"
							dangerouslySetInnerHTML={event.body}
						/>
					)}

					{/* ── Personal link to the online meeting (signed-up viewers only) ── */}
					{event.joinUrl && !event.isEventPast && (
						<div
							class="max-w-xl mx-auto mb-8 p-4 bg-info-bg border border-info-border rounded-lg text-center"
							data-testid="event-join-link"
						>
							<p class="text-sm text-text mb-2">
								{t("theme.event.joinLinkIntro")}
							</p>
							<a
								href={event.joinUrl}
								class="inline-block px-6 py-2 bg-[#0e1148] hover:bg-[#1a1d5e] text-white font-bold text-sm rounded-full"
							>
								{t("theme.event.joinMeeting")}
							</a>
							<p class="text-xs text-text-secondary mt-2">
								{t("theme.event.joinLinkHint")}
							</p>
						</div>
					)}

					{/* ── Sign-up of external and application events ── */}
					{!standard && !event.isEventPast && (
						<div class="flex justify-center mb-12">
							<EventSignupBox
								event={event}
								updateParticipation={updateParticipation}
								applyToEvent={applyToEvent}
								status={optimisticParticipationStatus}
								effectiveStatus={effectiveParticipationStatus}
							/>
						</div>
					)}

					{/* ── CTA Button ── */}
					{standard && !event.isEventPast && (
						<div class="flex justify-center mb-12">
							{!event.isLoggedIn ? (
								<a
									href="/login"
									class="inline-block px-10 py-3 bg-[#0e1148] hover:bg-[#1a1d5e] text-white font-['Lato',sans-serif] font-bold text-sm rounded-full transition-colors"
								>
									{t("theme.event.logInToRsvp")}
								</a>
							) : showBuyTickets ? (
								<Link
									href={event.checkoutUrl}
									class="inline-block px-10 py-3 bg-[#0e1148] hover:bg-[#1a1d5e] text-white font-['Lato',sans-serif] font-bold text-sm rounded-full transition-colors"
								>
									{t("theme.event.buyYourTickets")}
								</Link>
							) : showWaitlist ? (
								<Form action={updateParticipation}>
									{event.isFreeEvent &&
										event.hasSingleProduct &&
										event.products[0]?.id && (
											<input
												type="hidden"
												name="productId"
												value={event.products[0].id}
											/>
										)}
									<Button
										type="submit"
										name="status"
										value="maybe"
										size="lg"
										disabled={updateParticipation.isRunning}
									>
										{effectiveParticipationStatus === "maybe"
											? t("theme.event.onWaitlist")
											: t("theme.event.joinWaitlist")}
									</Button>
								</Form>
							) : showSalesClosed ? (
								<span class="inline-block px-10 py-3 bg-bg-muted text-white font-['Lato',sans-serif] font-bold text-sm rounded-full cursor-not-allowed">
									{t("theme.event.salesClosed")}
								</span>
							) : event.soldOut ? (
								// bg-orange-500: "Sold Out" visual indicator; no orange token in current palette, would need --color-orange-* added to theme.css if themes want different highlight
								<span class="inline-block px-10 py-3 bg-orange-500 text-white font-['Lato',sans-serif] font-bold text-sm rounded-full cursor-not-allowed">
									{t("theme.event.soldOut")}
								</span>
							) : event.requirements.length > 0 ? (
								// Answer the event requirements (food preference, photo consent …) before RSVPing.
								<div
									class="w-full max-w-xl space-y-3"
									data-testid="rsvp-requirements"
								>
									<p class="text-center text-text-secondary">
										{t("theme.event.beforeYouRegisterPleaseAnswer")}
									</p>
									<RequirementSteps
										steps={event.requirements}
										action={submitRequirement}
									/>
								</div>
							) : (
								<Form action={updateParticipation}>
									{event.isFreeEvent &&
										event.hasSingleProduct &&
										event.products[0]?.id && (
											<input
												type="hidden"
												name="productId"
												value={event.products[0].id}
											/>
										)}
									<ParticipationToggle
										currentStatus={effectiveParticipationStatus}
										disabled={updateParticipation.isRunning}
										onStatusChange={$((status: "yes" | "no" | "maybe") => {
											optimisticParticipationStatus.value = status;
										})}
									/>
								</Form>
							)}
						</div>
					)}

					{/* ── Feature Grid ── */}
					<FeatureGrid gap={20}>
						{/* Top-left: Save the Date */}
						<EventDateTile
							area="left-top"
							startDate={startDate}
							endDate={endDate}
							variant="dark"
							title={event.title}
							location={event.locationDisplay}
							description={
								event.body
									?.replace(/<[^>]+>/g, " ")
									.replace(/\s+/g, " ")
									.trim() || undefined
							}
							url={event.url}
							isPast={event.isEventPast}
						/>

						{/* Center: Location Map */}
						{event.locationDisplay ? (
							<LocationTile
								area="middle"
								image={mapImage}
								location={event.locationDisplay}
								lat={
									event.locationType !== "online" && event.latitude
										? parseFloat(event.latitude)
										: undefined
								}
								lng={
									event.locationType !== "online" && event.longitude
										? parseFloat(event.longitude)
										: undefined
								}
							/>
						) : (
							<ImageTile
								area="middle"
								image="https://picsum.photos/600/700"
								alt={t("theme.event.event")}
							/>
						)}

						{/* Top-right: Event Image */}
						{event.image2 && (
							<ImageTile
								area="right-top"
								image={event.image2}
								alt={event.title}
							/>
						)}

						{/* Bottom-left: Event Image */}
						{event.image1 && (
							<ImageTile
								area="left-bottom"
								image={event.image1}
								alt={event.title}
							/>
						)}

						{/* Bottom-right: Participants */}
						<ParticipantsTile
							area="right-bottom"
							participants={event.participants}
							participantCount={participantCount}
							summaryLine={t("theme.event.areGoingTo", { title: event.title })}
							emptyBody={t("theme.event.joinAndInviteYourFriends", {
								title: event.title,
							})}
							isLoggedIn={event.isLoggedIn}
							onSeeAll$={$(() => {
								showParticipantsModal.value = true;
							})}
							variant="dark"
						/>
					</FeatureGrid>

					{/* Participants modal */}
					{showParticipantsModal.value && (
						<ParticipantsModal
							participants={event.participants}
							title={t("theme.participantsModal.participants", {
								eventName: event.title,
							})}
							onClose$={$(() => {
								showParticipantsModal.value = false;
							})}
						/>
					)}

					{/* ── Tickets / What's Included Section ── */}
					{hasProducts && !event.isEventPast && (
						<div class="max-w-4xl mx-auto mt-16">
							<h2 class="font-['Rubik',sans-serif] font-bold text-[32px] leading-[1.3] text-black mb-6">
								{t("theme.event.tickets")}
							</h2>
							<p class="text-text-secondary text-base leading-relaxed mb-4">
								{t("theme.event.whatIsIncludedInYour")}
							</p>
							<div class="space-y-4">
								{event.products.map((product) => (
									<div key={product.id} class="flex items-start gap-3">
										<span class="text-text-muted mt-0.5">•</span>
										<div>
											<span class="font-medium text-text-heading">
												{product.name}
											</span>
											{product.price > 0 && (
												<span class="text-text-muted ml-2">
													— {formatCurrency(product.price, "EUR")}
												</span>
											)}
											{product.features &&
												(product.features as string[]).length > 0 && (
													<ul class="mt-1 ml-2 space-y-1">
														{(product.features as string[]).map(
															(feature, idx) => (
																<li
																	key={idx}
																	class="text-sm text-text-secondary flex items-start gap-2"
																>
																	<span class="text-border">·</span>
																	{feature}
																</li>
															),
														)}
													</ul>
												)}
										</div>
									</div>
								))}
							</div>
						</div>
					)}

					{/* ── Photo Gallery (past events, verified attendees) ── */}
					{event.isEventPast && event.hasAttended && (
						// Purple color palette for photo gallery feature highlight; no purple token in current palette, intentional visual distinction
						<div class="max-w-4xl mx-auto mt-16 bg-purple-50 border border-purple-200 rounded-[25px] p-8">
							<h3 class="font-['Rubik',sans-serif] font-semibold text-[24px] text-purple-900 mb-3">
								{t("theme.event.eventPhotos")}
							</h3>
							<p class="text-purple-800 mb-6">
								{t("theme.event.youAttendedThisEventView")}
							</p>
							<Link
								href={event.photosUrl}
								class="inline-block bg-purple-600 hover:bg-purple-700 text-white font-medium px-6 py-3 rounded-full transition-colors"
							>
								{t("theme.event.viewPhotoGallery")}
							</Link>
						</div>
					)}

					{/* ── Notes and articles about the event: announcement, updates, recap (newest first) ── */}
					{event.updates.length > 0 && (
						<section
							class="max-w-4xl mx-auto mt-16"
							data-testid="event-updates"
						>
							<h2 class="font-['Rubik',sans-serif] font-bold text-[24px] leading-[1.3] text-black mb-4">
								{t("theme.event.updates")}
							</h2>
							<div class="space-y-4">
								{event.updates.map((item) => (
									<StreamCard key={`${item.type}:${item.id}`} item={item} />
								))}
							</div>
						</section>
					)}

					{/* ── Organizer ── */}
					<div class="max-w-4xl mx-auto mt-16">
						<h2 class="font-['Rubik',sans-serif] font-bold text-[24px] leading-[1.3] text-black mb-4">
							{t("theme.event.organizedBy")}
						</h2>
						<div class="flex items-center gap-4">
							<div class="w-12 h-12 bg-[#034ea2] text-white rounded-full flex items-center justify-center font-semibold text-lg">
								{event.user.displayName.charAt(0).toUpperCase()}
							</div>
							<div>
								<a
									href={`/users/${event.user.id}`}
									class="font-medium text-text-heading text-lg hover:text-primary hover:underline"
								>
									{event.user.displayName}
								</a>
							</div>
						</div>
					</div>
				</div>
			</div>
		);
	},
);
