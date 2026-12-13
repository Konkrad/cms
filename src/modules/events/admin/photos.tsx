import { $, component$, useSignal } from "@qwik.dev/core";
import { routeAction$, z, zod$ } from "@qwik.dev/router";
import { deleteS3Objects, deriveThumbnailKey } from "~/core";
import {
	Alert,
	Card,
	ConfirmButton,
	formatDate,
	ImageUploader,
	t,
} from "~/core/ui";
import { photosService } from "../services/photos";
import { requireAdminEvent } from "./event-guards";
import type { AdminPhotosData } from "./photos-data";

export const useCreatePhoto = routeAction$(
	async (data, requestEvent) => {
		const { user, event } = await requireAdminEvent(requestEvent);
		const { params, fail } = requestEvent;
		if (new Date(event.startDate).getTime() > Date.now())
			return fail(409, { message: t("events.admin.photos.notYet") });

		// The file must live under this event's own gallery prefix, never another event's.
		if (
			!data.filePath.startsWith(`private/events/${params.id}/`) ||
			data.filePath.includes("..")
		) {
			return fail(400, { message: t("events.admin.photos.invalidPhotoPath") });
		}

		// Create photo record
		const photo = await photosService.create({
			eventId: params.id,
			filePath: data.filePath,
			uploadedBy: user.id,
		});

		return {
			success: true,
			photo,
		};
	},
	zod$({
		filePath: z.string().startsWith("private/events/").endsWith(".webp"),
	}),
);

export const useDeletePhoto = routeAction$(
	async (data, requestEvent) => {
		await requireAdminEvent(requestEvent);
		const { params, fail } = requestEvent;

		const photo = await photosService.getById(data.photoId);
		if (!photo || photo.eventId !== params.id) {
			return fail(404, { message: t("events.admin.photos.photoNotFound") });
		}

		// Delete from S3 (main + thumbnail)
		await deleteS3Objects([photo.filePath, deriveThumbnailKey(photo.filePath)]);

		// Delete from DB
		await photosService.delete(photo.id);

		return { success: true };
	},
	zod$({
		photoId: z.string().min(1),
	}),
);

type Props = { data: AdminPhotosData };

/**
 * An event's Photos tab: photos are uploaded here once the event has started (before, the tab
 * says from when) and shown to the people who came (checked in), never to anyone else.
 */
export const AdminEventPhotos = component$<Props>(({ data }) => {
	const { event, photos } = data;
	const createPhotoAction = useCreatePhoto();
	const deletePhotoAction = useDeletePhoto();
	const uploadError = useSignal<string | null>(null);

	return (
		<div class="space-y-6">
			<p class="text-sm text-gray-500">
				{t("events.admin.photos.uploadPhotosThatWillBe")}
			</p>

			{!event.started && (
				<Card>
					<p class="text-sm text-gray-700" data-testid="photos-not-yet">
						{t("events.admin.photos.fromStart", {
							date: formatDate(event.startDate, "dateTime"),
						})}
					</p>
				</Card>
			)}

			{event.started && (
				<Card>
					<ImageUploader
						path={`private/events/${event.id}/photos`}
						pipeline="gallery"
						autoUpload
						aspectRatio="4/3"
						onFileUploaded$={$(async (response: { filePath?: string }) => {
							if (!response.filePath) {
								uploadError.value = t(
									"events.admin.photos.uploadFailedNoFilePath",
								);
								return;
							}
							const result = await createPhotoAction.submit({
								filePath: response.filePath,
							});
							if (result.value?.success) window.location.reload();
							else
								uploadError.value =
									result.value?.message ||
									t("events.admin.photos.failedToRegisterPhoto");
						})}
					/>
					{uploadError.value && (
						<Alert variant="error" class="mt-4">
							{uploadError.value}
						</Alert>
					)}
				</Card>
			)}

			{event.started && (
				<Card>
					<h2 class="text-lg font-semibold text-gray-900 mb-4">
						{t("events.admin.photos.uploadedPhotos", { count: photos.length })}
					</h2>

					{photos.length === 0 ? (
						<div class="text-center py-8 text-gray-500">
							<p>{t("events.admin.photos.noPhotosUploadedYetUse")}</p>
						</div>
					) : (
						<div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
							{photos.map((photo) => (
								<div
									key={photo.id}
									class="relative aspect-square bg-gray-100 rounded-lg overflow-hidden group"
									data-testid="event-photo"
								>
									<img
										width={64}
										height={64}
										src={photo.thumbnailUrl || photo.fullUrl}
										alt={photo.filePath.split("/").pop()}
										class="w-full h-full object-cover"
										loading="lazy"
									/>
									<div class="absolute inset-0 flex flex-col justify-between bg-linear-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 has-[[role=dialog]]:opacity-100 transition-opacity">
										<div class="flex justify-end p-2">
											<ConfirmButton
												question={t("events.admin.photos.deleteThisPhoto")}
												label={t("events.admin.photos.delete")}
												variant="danger"
												onConfirm$={async () => {
													await deletePhotoAction.submit({ photoId: photo.id });
													window.location.reload();
												}}
											>
												{t("events.admin.photos.delete")}
											</ConfirmButton>
										</div>
										<div class="p-2">
											<p
												class="text-xs text-white truncate"
												title={photo.filePath}
											>
												{photo.filePath.split("/").pop()}
											</p>
											<p class="text-xs text-white/80">
												{formatDate(photo.uploadedAt)}
											</p>
										</div>
									</div>
								</div>
							))}
						</div>
					)}
				</Card>
			)}
		</div>
	);
});
