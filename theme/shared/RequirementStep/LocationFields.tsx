import { component$, useSignal } from "@qwik.dev/core";
import { AddressAutocomplete } from "~/components/ui/AddressAutocomplete";
import { formatCountry, t } from "~/contracts/i18n";

export type LocationFieldsProps = {
	/** The viewer's own city and country code (prefill). */
	values: Record<string, unknown>;
};

const text = (v: unknown) => (v == null ? "" : String(v));

/** Fields of the `core.location` requirement step (inside `RequirementStep`'s form). */
export const LocationFields = component$<LocationFieldsProps>(({ values }) => {
	const latitude = useSignal("");
	const longitude = useSignal("");
	const city = useSignal(text(values.city));
	const country = useSignal("");
	const countryCode = useSignal(text(values.countryCode));

	return (
		<div class="space-y-3">
			<input type="hidden" name="city" value={city.value} />
			<input type="hidden" name="latitude" value={latitude.value} />
			<input type="hidden" name="longitude" value={longitude.value} />
			{(city.value || countryCode.value) && (
				<p class="text-sm text-text-secondary" data-testid="location-current">
					{[city.value, formatCountry(countryCode.value)]
						.filter(Boolean)
						.join(", ")}
				</p>
			)}
			<AddressAutocomplete
				name="addressSearch"
				label={t("theme.locationFields.address")}
				placeholder={t("theme.locationFields.startTypingYourCityOr")}
				latitudeSignal={latitude}
				longitudeSignal={longitude}
				citySignal={city}
				countrySignal={country}
				countryCodeSignal={countryCode}
			/>
		</div>
	);
});
