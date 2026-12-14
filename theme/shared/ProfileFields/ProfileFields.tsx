import { component$ } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import { t } from "~/contracts/i18n";
import type { ProfileFieldData } from "~/contracts/users";

/**
 * What a profile says (#147): one row per key with the form's labels of its values. Renders only
 * what the loader returned: which values a viewer may see is decided on the server.
 */
export const ProfileFields = component$<{
	fields: ProfileFieldData[];
	/** The person's own profile: where they change their answers. */
	editPath?: string | null;
	/** Heading level of the section title. */
	heading?: "h2" | "h3";
}>(({ fields, editPath, heading = "h2" }) => {
	if (fields.length === 0 && !editPath) return null;
	const Heading = heading;
	return (
		<section data-testid="profile-fields">
			<div class="mb-3 flex items-center justify-between">
				<Heading
					class={
						heading === "h2"
							? "text-xl font-semibold text-text"
							: "font-semibold text-text"
					}
				>
					{t("theme.profileFields.title")}
				</Heading>
				{editPath && (
					<Link
						href={editPath}
						class="text-sm font-medium text-primary hover:underline"
						data-testid="profile-fields-edit"
					>
						{t("theme.profileFields.edit")}
					</Link>
				)}
			</div>
			{fields.length > 0 ? (
				<dl class="space-y-2 rounded-lg border border-border bg-white p-4">
					{fields.map((field) => (
						<div
							key={field.key}
							class="grid grid-cols-1 gap-1 md:grid-cols-3"
							data-field={field.key}
						>
							<dt class="text-sm text-text-muted">{field.title}</dt>
							<dd class="text-sm font-medium text-text-heading md:col-span-2">
								{field.values.map((v) => v.label).join(", ")}
							</dd>
						</div>
					))}
				</dl>
			) : (
				<p class="text-sm text-text-muted">{t("theme.profileFields.empty")}</p>
			)}
		</section>
	);
});
