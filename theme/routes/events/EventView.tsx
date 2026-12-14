import { $, component$, useSignal } from "@qwik.dev/core";
import { Form, Link } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button";
import type {
	ApplyToEventAction,
	EventViewData,
	SubmitRequirementAction,
	UpdateParticipationAction,
} from "~/contracts/events";
import { formatCurrency, formatDate, t } from "~/contracts/i18n";
import { LocationTile } from "~theme/blocks/FeatureBlock/LocationTile";
import { AddToCalendar } from "~theme/shared/AddToCalendar/AddToCalendar";
import { ParticipantsModal } from "~theme/shared/ParticipantsModal";
import { ParticipationToggle } from "~theme/shared/ParticipationToggle/ParticipationToggle";
import { PeopleCard } from "~theme/shared/PeopleCard/PeopleCard";
import { RequirementSteps } from "~theme/shared/RequirementStep/RequirementStep";
import { StreamList } from "~theme/shared/StreamList/StreamList";
import { EventSignupBox } from "./EventSignupBox";

const CTA =
	"block w-full px-6 py-3 bg-primary hover:bg-primary-light text-white text-center font-semibold text-sm transition-colors";
const CTA_OFF =
	"block w-full px-6 py-3 bg-bg-muted text-text-muted text-center font-semibold text-sm cursor-not-allowed";
const SECTION_TITLE = "text-2xl font-semibold text-text-heading mb-4";
const SIDE_TITLE =
	"text-sm font-semibold uppercase tracking-wide text-text-muted mb-2";

function sameDay(a: string, b: string): boolean {
	return formatDate(a, "dateLong") === formatDate(b, "dateLong");
}

/**
 * Themed view for the public event page. One column for reading (what it is, tickets,
 * updates from the organisers), one beside it for deciding (when, where, sign-up, who goes,
 * who organises it and which community it belongs to). On phones the deciding column comes
 * first.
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

		const hasCoordinates =
			event.locationType !== "online" && !!event.latitude && !!event.longitude;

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

		const plainDescription =
			event.body
				?.replace(/<[^>]+>/g, " ")
				.replace(/\s+/g, " ")
				.trim() || undefined;

		const oneDay = sameDay(event.startDate, event.endDate);

		return (
			<div class="bg-bg min-h-screen">
				{/* ── Header: community, title, when and where at a glance ── */}
				<header class="bg-bg-card border-b border-border">
					<div class="max-w-6xl mx-auto px-4 pt-8 pb-8">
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
						<h1 class="mt-3 font-semibold text-[34px] md:text-[48px] leading-[1.1] text-text-heading">
							{event.title}
						</h1>
						<p class="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-text-secondary">
							<span>
								<time dateTime={event.startDate}>
									{formatDate(event.startDate, "dateLong")}
								</time>
								{" · "}
								{formatDate(event.startDate, "time")}
								{" – "}
								{!oneDay && `${formatDate(event.endDate, "dateLong")} · `}
								{formatDate(event.endDate, "time")}
							</span>
							{event.locationDisplay && <span>{event.locationDisplay}</span>}
						</p>
						{event.isEventPast && (
							<p class="mt-3 inline-block bg-bg-muted text-text-secondary text-sm px-2 py-1">
								{t("theme.event.thisEventHasEnded")}
							</p>
						)}
					</div>
				</header>

				<div class="max-w-6xl mx-auto px-4 py-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_auto_1fr] items-start">
					{/* ── Side column: decide and sign up (first on phones) ── */}
					<aside class="order-1 flex flex-col gap-4 lg:col-start-2 lg:row-start-1">
						{/* RSVP feedback */}
						{updateParticipation.value &&
							"message" in updateParticipation.value && (
								<div class="p-3 bg-error-bg border border-error-border text-error text-center text-sm">
									{updateParticipation.value.message}
								</div>
							)}
						{effectiveParticipationStatus === "yes" && showFreeRSVP && (
							<div class="p-3 bg-success-bg border border-success-border text-success text-center text-sm">
								{t("theme.event.youReAttendingYourFree")}
							</div>
						)}
						{effectiveParticipationStatus === "maybe" && showWaitlist && (
							<div class="p-3 bg-info-bg border border-info-border text-info text-center text-sm">
								{t("theme.event.youReOnTheWaitlist")}
							</div>
						)}

						<section class="bg-bg-card border border-border">
							{event.image1 && (
								<img
									src={event.image1}
									alt={event.title}
									width={720}
									height={405}
									class="w-full aspect-video object-cover"
								/>
							)}
							<div class="p-5 flex flex-col gap-5">
								{/* When */}
								<div>
									<h2 class={SIDE_TITLE}>{t("theme.event.when")}</h2>
									<p class="font-medium text-text-heading">
										{formatDate(event.startDate, "dateLong")}
									</p>
									<p class="text-text-secondary">
										{formatDate(event.startDate, "time")}
										{" – "}
										{!oneDay && `${formatDate(event.endDate, "dateLong")} · `}
										{formatDate(event.endDate, "time")}
									</p>
									{!event.isEventPast && (
										<AddToCalendar
											class="mt-2"
											title={event.title}
											startDate={event.startDate}
											endDate={event.endDate}
											location={event.locationDisplay}
											description={plainDescription}
											url={event.url}
										/>
									)}
								</div>

								{/* Where */}
								{event.locationDisplay && (
									<div data-testid="event-where">
										<h2 class={SIDE_TITLE}>{t("theme.event.where")}</h2>
										<p class="font-medium text-text-heading">
											{event.locationDisplay}
										</p>
										{hasCoordinates && (
											<div class="mt-3 h-40 bg-bg-muted">
												<LocationTile
													compact
													image=""
													location={event.locationDisplay}
													lat={Number.parseFloat(event.latitude as string)}
													lng={Number.parseFloat(event.longitude as string)}
												/>
											</div>
										)}
									</div>
								)}

								{/* Price */}
								{hasProducts && !event.isEventPast && (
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

								{/* Sign-up of standard events */}
								{standard && !event.isEventPast && (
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
											<span class={CTA_OFF}>
												{t("theme.event.salesClosed")}
											</span>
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
													onStatusChange={$(
														(status: "yes" | "no" | "maybe") => {
															optimisticParticipationStatus.value = status;
														},
													)}
												/>
											</Form>
										)}
									</div>
								)}
							</div>
						</section>
					</aside>

					{/* ── Side column, lower part: who goes, who is behind it (after the text on phones) ── */}
					<aside class="order-3 flex flex-col gap-4 lg:col-start-2 lg:row-start-2">
						<PeopleCard
							title={t("theme.event.whoIsGoing")}
							people={event.participants}
							count={participantCount}
							countLabel={t("theme.event.peopleGoing", {
								count: participantCount,
							})}
							emptyLabel={t("theme.event.beTheFirstToSignUp")}
							seeAllLabel={t("theme.event.seeEveryone")}
							onSeeAll$={$(() => {
								showParticipantsModal.value = true;
							})}
							testId="event-participants"
						/>

						{/* Who is behind it */}
						<section class="bg-bg-card border border-border p-5 flex flex-col gap-4">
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
							<div>
								<h2 class={SIDE_TITLE}>{t("theme.event.community")}</h2>
								<a
									href={event.host.url}
									class="font-medium text-text-heading hover:text-primary hover:underline"
								>
									{event.host.name}
								</a>
							</div>
						</section>
					</aside>

					{/* ── Main column: read ── */}
					<main class="order-2 flex flex-col gap-10 min-w-0 lg:col-start-1 lg:row-start-1 lg:row-span-3">
						{event.body && (
							<section>
								<h2 class={SECTION_TITLE}>{t("theme.event.aboutThisEvent")}</h2>
								<div
									class="prose max-w-none text-text"
									dangerouslySetInnerHTML={event.body}
								/>
							</section>
						)}

						{event.image2 && (
							<img
								src={event.image2}
								alt={event.title}
								width={960}
								height={540}
								class="w-full aspect-video object-cover"
							/>
						)}

						{/* Photo gallery (past events, verified attendees) */}
						{event.isEventPast && event.hasAttended && (
							<section class="bg-bg-card border border-border p-6">
								<h2 class="text-xl font-semibold text-text-heading mb-2">
									{t("theme.event.eventPhotos")}
								</h2>
								<p class="text-text-secondary mb-4">
									{t("theme.event.youAttendedThisEventView")}
								</p>
								<Link
									href={event.photosUrl}
									class="inline-block bg-primary hover:bg-primary-light text-white font-semibold text-sm px-6 py-3 transition-colors"
								>
									{t("theme.event.viewPhotoGallery")}
								</Link>
							</section>
						)}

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

						{/* What the tickets include */}
						{hasProducts && !event.isEventPast && (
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
					</main>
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
