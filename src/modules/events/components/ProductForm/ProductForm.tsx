import { component$, type Signal, useSignal } from "@qwik.dev/core";
import {
	ImageUploader,
	Input,
	publicImageUrlFromKey,
	TextArea,
	t,
} from "~/core/ui";

/**
 * The fields of a new product, for an inventory group's "Add product" dialog. The image is
 * uploaded when the form is sent: the dialog sets `uploadTrigger`.
 */
export const ProductFields = component$<{ uploadTrigger: Signal<boolean> }>(
	({ uploadTrigger }) => {
		const currentImageKey = useSignal("");
		return (
			<>
				<Input
					id="product-name"
					name="name"
					label={t("events.productForm.productName")}
					required
				/>
				<Input
					id="product-price"
					name="price"
					label={t("events.productForm.priceEur")}
					type="number"
					step="0.01"
					min="0"
					required
				/>
				<Input
					id="product-max-quantity"
					name="maxQuantity"
					label={t("events.productForm.maxQuantityPerPurchase")}
					type="number"
					min="0"
					placeholder={t("events.productForm.n0Unlimited")}
					required
				/>
				<Input
					name="participantCapacity"
					label={t("events.productForm.participantCapacity")}
					type="number"
					min="1"
					value="1"
					placeholder={t("events.productForm.numberOfParticipantsPerProduct")}
					required
				/>
				<TextArea
					name="features"
					label={t("events.productForm.featuresCommaSeparated")}
					rows={3}
					placeholder={t("events.productForm.feature1Feature2Feature")}
				/>
				<div>
					<p class="mb-1 block text-sm font-medium">
						{t("events.productForm.productImage")}
					</p>
					<ImageUploader
						path="public/events/products"
						pipeline="standard"
						name="imageKey"
						triggerSignal={uploadTrigger}
						aspectRatio="1/1"
						crop
						cropAspectRatio="1/1"
						onFileUploaded$={(response: { filePath?: string }) => {
							if (response.filePath) currentImageKey.value = response.filePath;
						}}
						currentUrl={
							currentImageKey.value
								? (publicImageUrlFromKey(currentImageKey.value) ?? undefined)
								: undefined
						}
						currentValue={currentImageKey.value}
					/>
				</div>
			</>
		);
	},
);
