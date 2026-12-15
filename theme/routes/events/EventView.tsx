import { $, component$, useSignal } from "@qwik.dev/core";
import { Form, Link } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button";
import type {
	ApplyToEventAction,
	EventTeamMember,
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
import { Avatar } from "~theme/shared/StreamList/Avatar";
import { StreamList } from "~theme/shared/StreamList/StreamList";
import { EventSignupBox } from "./EventSignupBox";

const CTA =
	"block w-full px-6 py-3 bg-primary hover:bg-primary-light text-white text-center font-semibold text-sm transition-colors";
const CTA_OFF =
	"block w-full px-6 py-3 bg-bg-muted text-text-muted text-center font-semibold text-sm cursor-not-allowed";
const SECTION_TITLE = "text-2xl font-semibold text-text-heading mb-4";
const SIDE_TITLE =
	"text-sm font-semibold uppercase tracking-wide text-text-muted mb-2";

/** What someone does on the event's team, as visitors read it. */
function roleLabel(role: EventTeamMember["role"]): string {
	switch (role) {
		case "organiser":
			return t("theme.event.roleOrganiser");
		case "speaker":
			return t("theme.event.roleSpeaker");
		case "volunteer":
			return t("theme.event.roleVolunteer");
		case "crew":
			return t("theme.event.roleCrew");
	}
}

/**
 * Themed view for the public event page, in three bands. On top, what it is and how to sign
 * up: the community it belongs to, the title, the description and the sign-up. Then the
 * overview grid: when (with "add to calendar"), where, pictures and who is going. Below it,
 * the details: updates from the organisers and the tickets, beside who organises it and which
 * community it belongs to.
 */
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

		const prices = event.products.map((p) => p.price);
		const lowestPrice = prices.length ? Math.min(...prices) : 0;

		const showParticipantsModal = useSignal(false);
		const optimisticParticipationStatus = useSignal<
			"yes" | "no" | "maybe" | null
		>(null);

		const effectiveParticipationStatus =
			optimisticParticipationStatus.value ??
			event.userParticipation?.status ??
			null;

		// Signed up: a bought ticket, or "going". A bought ticket can't be undone
		// here. The panel follows the saved answer (not the optimistic one), so a
		// click on the toggle doesn't swap the panel away before its form submits.
		const paidTicket = event.hasUserTicket && !event.isFreeEvent;
		const savedStatus = event.userParticipation?.status ?? null;
		const isGoing = paidTicket || savedStatus === "yes";
		// Taking part: a lean page about their event (ticket, updates, team) instead of the
		// page that sells it; after the event, for those who came, the photos come first.
		const lean =
			(standard && isGoing && !event.isEventPast) ||
			(event.isEventPast && event.hasAttended);

		const plainDescription =
			event.body
				?.replace(/<[^>]+>/g, " ")
				.replace(/\s+/g, " ")
				.trim() || undefined;

		const statusArea = (
			<>
				{/* RSVP feedback */}
				{updateParticipation.value &&
					"message" in updateParticipation.value && (
						<div class="p-3 bg-error-bg border border-error-border text-error text-center text-sm">
							{updateParticipation.value.message}
						</div>
					)}
				{/* Right after answering "going" here (the panel below says it from then on) */}
				{optimisticParticipationStatus.value === "yes" && showFreeRSVP && (
					<div class="p-3 bg-success-bg border border-success-border text-success text-center text-sm">
						{t("theme.event.youReAttendingYourFree")}
					</div>
				)}
				{effectiveParticipationStatus === "maybe" && showWaitlist && (
					<div class="p-3 bg-info-bg border border-info-border text-info text-center text-sm">
						{t("theme.event.youReOnTheWaitlist")}
					</div>
				)}
				{/* Personal link to the online meeting (signed-up viewers only) */}
				{event.joinUrl && !event.isEventPast && (
					<div
						class="p-4 bg-info-bg border border-info-border"
						data-testid="event-join-link"
					>
						<p class="text-sm text-text mb-3">
							{t("theme.event.joinLinkIntro")}
						</p>
						<a href={event.joinUrl} class={CTA}>
							{t("theme.event.joinMeeting")}
						</a>
						<p class="text-xs text-text-secondary mt-2">
							{t("theme.event.joinLinkHint")}
						</p>
					</div>
				)}

				{/* Sign-up of external and application events */}
				{!standard && !event.isEventPast && (
					<EventSignupBox
						event={event}
						updateParticipation={updateParticipation}
						applyToEvent={applyToEvent}
						status={optimisticParticipationStatus}
						effectiveStatus={effectiveParticipationStatus}
					/>
				)}

				{/* After the event, for those who did not come (attendees get their own page) */}
				{event.isEventPast && !event.hasAttended && (
					<div
						class="p-5 bg-bg-muted text-center"
						data-testid="event-state-past"
					>
						<p class="font-semibold text-text-heading">
							{t("theme.event.thisEventHasEnded")}
						</p>
						<p class="text-sm text-text-secondary mt-1">
							{event.updates.length > 0
								? t("theme.event.pastWithRecap")
								: t("theme.event.pastPhotosForAttendees")}
						</p>
					</div>
				)}

				{/* Signed up: what they need next, and changing their answer */}
				{standard && !event.isEventPast && isGoing && (
					<div
						class="p-5 bg-success-bg border border-success-border flex flex-col gap-3 text-center"
						data-testid="event-state-going"
					>
						<p class="font-semibold text-success">
							{t("theme.event.youAreGoing")}
						</p>
						{event.ticketsUrl && (
							<a href={event.ticketsUrl} class={CTA}>
								{t("theme.event.showMyTicket")}
							</a>
						)}
						{showBuyTickets && (
							<Link
								href={event.checkoutUrl}
								class="text-sm font-medium text-primary hover:underline"
							>
								{t("theme.event.buyMoreTickets")}
							</Link>
						)}
						{!paidTicket && (
							<div class="flex flex-col items-center gap-2 pt-1">
								<p class="text-xs text-text-secondary">
									{t("theme.event.changeYourAnswer")}
								</p>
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
							</div>
						)}
					</div>
				)}
				{standard && !event.isEventPast && !isGoing && savedStatus === "no" && (
					<div
						class="p-5 bg-bg-muted flex flex-col items-center gap-3 text-center"
						data-testid="event-state-not-going"
					>
						<p class="font-semibold text-text-heading">
							{t("theme.event.youSaidNo")}
						</p>
						<p class="text-xs text-text-secondary">
							{t("theme.event.changedYourMind")}
						</p>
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
					</div>
				)}

				{/* Not signed up yet: how to sign up */}
				{standard && !event.isEventPast && !isGoing && savedStatus !== "no" && (
					<div data-testid="event-cta">
						{!event.isLoggedIn ? (
							<a href="/login" class={CTA}>
								{t("theme.event.logInToRsvp")}
							</a>
						) : showBuyTickets ? (
							<Link href={event.checkoutUrl} class={CTA}>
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
									class="w-full"
									disabled={updateParticipation.isRunning}
								>
									{effectiveParticipationStatus === "maybe"
										? t("theme.event.onWaitlist")
										: t("theme.event.joinWaitlist")}
								</Button>
							</Form>
						) : showSalesClosed ? (
							<span class={CTA_OFF}>{t("theme.event.salesClosed")}</span>
						) : event.soldOut ? (
							<span class={CTA_OFF}>{t("theme.event.soldOut")}</span>
						) : event.requirements.length > 0 ? (
							// Answer the event requirements (food preference, photo consent …) before RSVPing.
							<div class="space-y-3" data-testid="rsvp-requirements">
								<p class="text-text-secondary text-sm">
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
			</>
		);

		return (
			<div class="bg-bg-card">
				<div class="max-w-[1290px] mx-auto px-4 py-12">
					{/* ── What it is and how to sign up ── */}
					<header class="max-w-3xl mx-auto text-center mb-10">
						<a
							href={event.host.url}
							class="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-primary"
							data-testid="event-host"
						>
							<svg
								aria-hidden="true"
								viewBox="0 0 24 24"
								class="w-4 h-4"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
							>
								<path d="M17 20h5v-2a3 3 0 0 0-5.36-1.86M17 20H7m10 0v-2c0-.66-.13-1.28-.36-1.86M7 20H2v-2a3 3 0 0 1 5.36-1.86M7 20v-2c0-.66.13-1.28.36-1.86m0 0a5 5 0 0 1 9.28 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />
							</svg>
							{event.host.name}
						</a>
						<h1 class="mt-3 font-semibold text-[40px] md:text-[56px] leading-[1.1] text-text-heading">
							{event.title}
						</h1>
						{!lean && event.body && (
							<div
								class="prose max-w-none mt-6 text-text-secondary leading-relaxed"
								dangerouslySetInnerHTML={event.body}
							/>
						)}
					</header>

					{lean && event.isEventPast ? (
						/* ── Came to it: thanks and the photos first ── */
						<section
							class="mb-16 flex flex-col gap-5"
							data-testid="event-state-attended"
						>
							<div class="text-center">
								<p class="text-xl font-semibold text-success">
									{t("theme.event.thanksForComing")}
								</p>
								<p class="text-sm text-text-secondary mt-1">
									{event.photoPreview && event.photoPreview.total > 0
										? t("theme.event.photosFromTheDay")
										: t("theme.event.noPhotosYet")}
								</p>
							</div>
							{event.photoPreview && event.photoPreview.photos.length > 0 && (
								<div
									class="grid grid-cols-3 md:grid-cols-6 gap-3"
									data-testid="event-photo-strip"
								>
									{event.photoPreview.photos.map((photo) => (
										<a
											key={photo.id}
											href={event.photosUrl}
											class="block aspect-square overflow-hidden rounded-[18px] bg-bg-muted"
										>
											<img
												src={photo.url}
												alt=""
												width={300}
												height={300}
												loading="lazy"
												class="w-full h-full object-cover hover:scale-105 transition-transform"
											/>
										</a>
									))}
								</div>
							)}
							<Link href={event.photosUrl} class={`${CTA} max-w-md mx-auto`}>
								{event.photoPreview && event.photoPreview.total > 0
									? t("theme.event.seeAllPhotos", {
											count: event.photoPreview.total,
										})
									: t("theme.event.viewPhotoGallery")}
							</Link>
						</section>
					) : lean ? (
						/* ── Going: their ticket, when and where in one row ── */
						<div class="grid gap-5 md:grid-cols-3 mb-16 items-stretch">
							<div class="flex flex-col gap-4 [&>div]:rounded-[25px]">
								{statusArea}
							</div>
							<EventDateTile
								startDate={new Date(event.startDate)}
								endDate={new Date(event.endDate)}
								variant="dark"
								title={event.title}
								location={event.locationDisplay}
								description={plainDescription}
								url={event.url}
								isPast={event.isEventPast}
							/>
							<div class="min-h-[280px] rounded-[25px] overflow-hidden">
								<LocationTile
									image={mapImage}
									location={event.locationDisplay || t("theme.event.event")}
									lat={
										event.locationType !== "online" && event.latitude
											? Number.parseFloat(event.latitude)
											: undefined
									}
									lng={
										event.locationType !== "online" && event.longitude
											? Number.parseFloat(event.longitude)
											: undefined
									}
								/>
							</div>
						</div>
					) : (
						<div class="max-w-md mx-auto mb-12 flex flex-col gap-4">
							{statusArea}
						</div>
					)}

					{/* ── Overview: when, where, pictures, who is going ── */}
					{!lean && (
						<FeatureGrid gap={20}>
							<EventDateTile
								area="left-top"
								startDate={new Date(event.startDate)}
								endDate={new Date(event.endDate)}
								variant="dark"
								title={event.title}
								location={event.locationDisplay}
								description={plainDescription}
								url={event.url}
								isPast={event.isEventPast}
							/>

							{event.locationDisplay ? (
								<LocationTile
									area="middle"
									image={mapImage}
									location={event.locationDisplay}
									lat={
										event.locationType !== "online" && event.latitude
											? Number.parseFloat(event.latitude)
											: undefined
									}
									lng={
										event.locationType !== "online" && event.longitude
											? Number.parseFloat(event.longitude)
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

							{event.image2 && (
								<ImageTile
									area="right-top"
									image={event.image2}
									alt={event.title}
								/>
							)}

							{event.image1 && (
								<ImageTile
									area="left-bottom"
									image={event.image1}
									alt={event.title}
								/>
							)}

							<ParticipantsTile
								area="right-bottom"
								participants={event.participants}
								participantCount={participantCount}
								summaryLine={t("theme.event.areGoingTo", {
									title: event.title,
								})}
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
					)}

					{/* ── Details: updates and tickets, beside who is behind it ── */}
					<div class="mt-16 grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
						<div class="flex flex-col gap-12 min-w-0">
							{/* Notes and articles about the event: announcement, updates, recap (newest first) */}
							<section data-testid="event-updates-section">
								<h2 class={SECTION_TITLE}>
									{t("theme.event.updatesFromOrganisers")}
								</h2>
								{event.updates.length > 0 ? (
									<div data-testid="event-updates">
										<StreamList items={event.updates} hideSubject />
									</div>
								) : (
									<p class="text-text-muted bg-bg-card border border-dashed border-border p-5">
										{event.isEventPast
											? t("theme.event.noUpdatesPast")
											: t("theme.event.noUpdatesYet")}
									</p>
								)}
							</section>

							{/* Taking part: the description is there when needed, not in the way */}
							{lean && event.body && (
								<details
									class="group bg-bg border border-border"
									data-testid="event-about"
								>
									<summary class="cursor-pointer select-none p-5 font-semibold text-text-heading">
										{t("theme.event.aboutThisEvent")}
									</summary>
									<div
										class="prose max-w-none px-5 pb-5 text-text-secondary leading-relaxed"
										dangerouslySetInnerHTML={event.body}
									/>
								</details>
							)}

							{/* What the tickets include */}
							{!lean && hasProducts && !event.isEventPast && (
								<section>
									<h2 class={SECTION_TITLE}>{t("theme.event.tickets")}</h2>
									<div class="flex flex-col gap-3">
										{event.products.map((product) => (
											<div
												key={product.id}
												class="bg-bg-card border border-border p-4"
											>
												<div class="flex items-baseline justify-between gap-4">
													<span class="font-medium text-text-heading">
														{product.name}
													</span>
													<span class="text-text-secondary shrink-0">
														{product.price > 0
															? formatCurrency(product.price, "EUR")
															: t("theme.event.free")}
													</span>
												</div>
												{product.features &&
													(product.features as string[]).length > 0 && (
														<ul class="mt-2 space-y-1">
															{(product.features as string[]).map(
																(feature, idx) => (
																	<li
																		key={idx}
																		class="text-sm text-text-secondary flex items-start gap-2"
																	>
																		<span aria-hidden="true">✓</span>
																		{feature}
																	</li>
																),
															)}
														</ul>
													)}
											</div>
										))}
									</div>
								</section>
							)}
						</div>

						<aside class="flex flex-col gap-4">
							<section class="bg-bg border border-border p-5 flex flex-col gap-4">
								<div>
									<h2 class={SIDE_TITLE}>{t("theme.event.organizedBy")}</h2>
									<a
										href={event.user.profileUrl}
										class="flex items-center gap-3 group"
									>
										<span class="w-9 h-9 rounded-full bg-primary-dark text-white flex items-center justify-center font-semibold">
											{event.user.displayName.charAt(0).toUpperCase()}
										</span>
										<span class="font-medium text-text-heading group-hover:text-primary group-hover:underline">
											{event.user.displayName}
										</span>
									</a>
								</div>
								{event.team.length > 0 && (
									<div data-testid="event-team">
										<h2 class={SIDE_TITLE}>{t("theme.event.team")}</h2>
										<ul class="flex flex-col gap-3">
											{event.team.map((member) => (
												<li key={member.id}>
													<a
														href={member.profileUrl}
														class="flex items-center gap-3 group"
													>
														<Avatar
															displayName={member.displayName}
															avatarUrl={member.avatarUrl}
															size="sm"
														/>
														<span class="flex flex-col min-w-0">
															<span class="font-medium text-text-heading truncate group-hover:text-primary group-hover:underline">
																{member.displayName}
															</span>
															<span class="text-xs text-text-secondary">
																{roleLabel(member.role)}
															</span>
														</span>
													</a>
												</li>
											))}
										</ul>
									</div>
								)}
								<div>
									<h2 class={SIDE_TITLE}>{t("theme.event.community")}</h2>
									<a
										href={event.host.url}
										class="font-medium text-text-heading hover:text-primary hover:underline"
									>
										{event.host.name}
									</a>
								</div>
								{lean && participantCount > 0 && (
									<div>
										<h2 class={SIDE_TITLE}>{t("theme.event.whoIsGoing")}</h2>
										<button
											type="button"
											class="text-left font-medium text-text-heading hover:text-primary hover:underline"
											onClick$={() => {
												showParticipantsModal.value = true;
											}}
										>
											{t("theme.event.peopleGoing", {
												count: participantCount,
											})}
										</button>
									</div>
								)}
								{!lean && hasProducts && !event.isEventPast && (
									<div>
										<h2 class={SIDE_TITLE}>{t("theme.event.price")}</h2>
										<p class="font-medium text-text-heading">
											{event.isFreeEvent
												? t("theme.event.free")
												: prices.length > 1 && lowestPrice > 0
													? t("theme.event.fromPrice", {
															price: formatCurrency(lowestPrice, "EUR"),
														})
													: formatCurrency(Math.max(...prices), "EUR")}
										</p>
									</div>
								)}
							</section>
						</aside>
					</div>
				</div>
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
			</div>
		);
	},
);
