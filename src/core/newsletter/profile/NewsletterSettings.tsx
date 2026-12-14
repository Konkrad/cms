import { component$ } from "@qwik.dev/core";
import { Form } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button/Button";
import { t } from "~/core/i18n";
import type { useSetNewsletterSubscription } from "./useSetNewsletterSubscription";

/**
 * The newsletter opt-in in the person's settings (#40). Shown only while a newsletter
 * platform is configured. Opt-in: nobody gets the newsletter without ticking it here.
 */
export const NewsletterSettings = component$<{
	subscribed: boolean;
	action: ReturnType<typeof useSetNewsletterSubscription>;
}>(({ subscribed, action }) => (
	<section id="newsletter" class="space-y-3" data-testid="newsletter-settings">
		<h2 class="text-xl font-semibold text-text">
			{t("core.newsletter.title")}
		</h2>
		<p class="text-sm text-text-secondary">
			{subscribed
				? t("core.newsletter.subscribedIntro")
				: t("core.newsletter.intro")}
		</p>
		<Form action={action}>
			<input
				type="hidden"
				name="subscribed"
				value={subscribed ? "false" : "true"}
			/>
			<Button
				type="submit"
				variant={subscribed ? "secondary" : "primary"}
				disabled={action.isRunning}
				data-testid="newsletter-toggle"
			>
				{subscribed
					? t("core.newsletter.unsubscribe")
					: t("core.newsletter.subscribe")}
			</Button>
		</Form>
	</section>
));
