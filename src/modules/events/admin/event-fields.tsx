import {
	$,
	component$,
	type NoSerialize,
	noSerialize,
	type QRL,
	type Signal,
	Slot,
	useSignal,
} from "@qwik.dev/core";
import { z } from "@qwik.dev/router";
import {
	AddressAutocomplete,
	BlockNoteEditor,
	FormSection,
	ImageUploader,
	Input,
	Select,
	SmartDatePicker,
	t,
	VISIBILITIES,
	type Visibility,
	VisibilitySelector,
} from "~/core/ui";

/**
 * The event's own fields, the same on New event and on the event's Details tab: Content,
 * When and where, then (projected) anything the page adds, then Visibility.
 */
export const eventFieldsSchema = {
	title: z.string().trim().min(1, t("events.admin.edit.titleIsRequired")),
	body: z.string().min(1, t("events.admin.edit.descriptionIsRequired")),
	startDate: z.string().min(1, t("events.admin.edit.startDateIsRequired")),
	endDate: z.string().min(1, t("events.admin.edit.endDateIsRequired")),
	address: z.string().optional(),
	city: z.string().optional(),
	country: z.string().optional(),
	latitude: z.string().optional(),
	longitude: z.string().optional(),
	locationType: z.enum(["in_person", "online", "hybrid"]),
	onlineUrl: z
		.string()
		.url(t("events.admin.edit.invalidUrl"))
		.optional()
		.or(z.literal("")),
	visibility: z.enum(VISIBILITIES),
	image1: z.string().optional(),
	image2: z.string().optional(),
};

const eventFieldsObject = z.object(eventFieldsSchema);
type EventFieldsInput = z.infer<typeof eventFieldsObject>;

/** The columns the fields write, or the reason they cannot be saved. */
export function eventFieldColumns(data: EventFieldsInput) {
	// An address is needed unless the event is online only; an online link unless in person only.
	if (data.locationType !== "online" && !data.address?.trim())
		return { error: t("events.admin.edit.locationIsRequired") } as const;
	if (data.locationType !== "in_person" && !data.onlineUrl)
		return { error: t("events.admin.edit.onlineUrlIsRequired") } as const;
	const online = data.locationType === "online";
	return {
		title: data.title,
		body: data.body,
		startDate: new Date(data.startDate).toISOString(),
		endDate: new Date(data.endDate).toISOString(),
		address: online ? null : data.address?.trim() || null,
		city: online ? null : data.city || null,
		country: online ? null : data.country || null,
		latitude: online ? null : data.latitude || null,
		longitude: online ? null : data.longitude || null,
		locationType: data.locationType,
		onlineUrl:
			data.locationType === "in_person" ? null : data.onlineUrl || null,
		visibility: data.visibility,
		image1: data.image1 || null,
		image2: data.image2 || null,
	};
}

export type EventFieldValues = {
	title: string;
	body: string;
	startDate: string;
	endDate: string;
	address: string | null;
	city: string | null;
	country: string | null;
	latitude: string | null;
	longitude: string | null;
	locationType: string;
	onlineUrl: string | null;
	visibility: Visibility;
	image1: string | null;
	image1Url: string | null;
	image2: string | null;
	image2Url: string | null;
};

/**
 * A form with image uploads: Save first uploads both pictures, then sends the fields as the
 * person left them (re-rendering the form while saving puts the loaded values back into the
 * inputs) with the uploaded keys.
 */
export function useUploadThenSubmit(send$: QRL<(data: FormData) => unknown>) {
	const formRef = useSignal<HTMLFormElement>();
	const busy = useSignal(false);
	const triggerUpload = useSignal(false);
	const settled = useSignal(0);
	const typed = useSignal<NoSerialize<FormData>>();

	const onSubmit$ = $(() => {
		if (formRef.value) typed.value = noSerialize(new FormData(formRef.value));
		busy.value = true;
		triggerUpload.value = true;
	});
	const onSettled$ = $(async () => {
		settled.value++;
		if (settled.value !== 2 || !formRef.value || !typed.value) return;
		const data = typed.value;
		const now = new FormData(formRef.value);
		for (const name of ["image1", "image2"])
			data.set(name, String(now.get(name) ?? ""));
		await send$(data);
	});
	/** After a refusal: let the person change the fields and save again. */
	const reset$ = $(() => {
		busy.value = false;
		settled.value = 0;
		triggerUpload.value = false;
	});
	return { formRef, busy, triggerUpload, onSubmit$, onSettled$, reset$ };
}

type Props = {
	values?: EventFieldValues;
	/** The visibilities the person may pick here. */
	visibilities: readonly Visibility[];
	triggerUpload: Signal<boolean>;
	onImageSettled$: QRL<() => void>;
};

export const EventFields = component$<Props>(
	({ values, visibilities, triggerUpload, onImageSettled$ }) => {
		const locationType = useSignal(values?.locationType ?? "in_person");
		const body = useSignal(values?.body ?? "");
		const latitude = useSignal(values?.latitude ?? "");
		const longitude = useSignal(values?.longitude ?? "");
		const city = useSignal(values?.city ?? "");
		const country = useSignal(values?.country ?? "");
		// Keeping the current visibility is always allowed (an approved public event stays public).
		const visibilityOptions = VISIBILITIES.filter(
			(v) => visibilities.includes(v) || v === values?.visibility,
		);

		return (
			<>
				<FormSection title={t("events.admin.edit.sectionContent")}>
					<Input
						name="title"
						label={t("events.admin.edit.title")}
						placeholder={t("events.admin.new.eGMonthlyCommunityMeetup")}
						value={values?.title ?? ""}
						required
					/>
					<div>
						<p class="block text-sm font-medium text-gray-700 mb-1">
							{t("events.admin.edit.description")}
							<span class="text-error ml-1">*</span>
						</p>
						<div class="border border-gray-300 rounded-lg overflow-hidden">
							<BlockNoteEditor
								editorState={null}
								content={values?.body ?? ""}
								onChange$={(html: string) => {
									body.value = html;
								}}
								uploadUrl="/api/images"
							/>
						</div>
						<input type="hidden" name="body" value={body.value} />
					</div>
					<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
						{(["image1", "image2"] as const).map((name) => (
							<div key={name}>
								<p class="text-sm font-medium text-gray-700 mb-1">
									{name === "image1"
										? t("events.admin.edit.imageLeftSquare")
										: t("events.admin.edit.imageRightSquare")}
								</p>
								<ImageUploader
									name={name}
									path="public/events"
									triggerSignal={triggerUpload}
									aspectRatio="1/1"
									crop
									cropAspectRatio="1/1"
									onSettled$={onImageSettled$}
									currentUrl={values?.[`${name}Url`] || undefined}
									currentValue={values?.[name] || undefined}
									removable
								/>
							</div>
						))}
					</div>
				</FormSection>

				<FormSection title={t("events.admin.edit.sectionWhenWhere")}>
					<SmartDatePicker
						startDateName="startDate"
						endDateName="endDate"
						label={t("events.admin.edit.dateTime")}
						startValue={values?.startDate}
						endValue={values?.endDate}
						required
					/>
					<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
						<Select
							name="locationType"
							label={t("events.admin.edit.locationType")}
							value={locationType.value}
							onChange$={(e) => {
								locationType.value = (e.target as HTMLSelectElement).value;
							}}
						>
							<option
								value="in_person"
								selected={locationType.value === "in_person"}
							>
								{t("events.admin.edit.inPerson")}
							</option>
							<option value="online" selected={locationType.value === "online"}>
								{t("events.admin.edit.online")}
							</option>
							<option value="hybrid" selected={locationType.value === "hybrid"}>
								{t("events.admin.edit.hybrid")}
							</option>
						</Select>
						{locationType.value !== "online" && (
							<AddressAutocomplete
								name="address"
								label={t("events.admin.edit.locationAddress")}
								placeholder={t("events.admin.new.startTypingAnAddress")}
								required
								value={values?.address ?? ""}
								latitudeSignal={latitude}
								longitudeSignal={longitude}
								citySignal={city}
								countrySignal={country}
							/>
						)}
					</div>
					{locationType.value !== "in_person" && (
						<Input
							name="onlineUrl"
							label={t("events.admin.edit.onlineMeetingUrl")}
							placeholder={t("events.admin.new.httpsZoomUsJ")}
							value={values?.onlineUrl ?? ""}
							required
						/>
					)}
				</FormSection>

				<Slot />

				<FormSection title={t("events.admin.edit.sectionVisibility")}>
					<VisibilitySelector
						name="visibility"
						value={values?.visibility ?? visibilityOptions[0]}
						options={visibilityOptions}
					/>
				</FormSection>
			</>
		);
	},
);
