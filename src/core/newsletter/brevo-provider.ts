import {
	type NewsletterProvider,
	NewsletterProviderError,
} from "~/core/newsletter/provider";

interface BrevoOptions {
	apiKey: string;
	listId: number;
	/** `https://api.brevo.com/v3` unless a mock is used in tests. */
	apiBaseUrl: string;
}

/**
 * Brevo (formerly Sendinblue) marketing API v3: contacts live on one list, each issue becomes
 * an email campaign to that list, sent at once. Brevo puts each recipient's unsubscribe link
 * in place of `{{ unsubscribe }}` and keeps them off later campaigns.
 */
export function createBrevoProvider(options: BrevoOptions): NewsletterProvider {
	const call = async (method: string, path: string, body?: unknown) => {
		const res = await fetch(`${options.apiBaseUrl}${path}`, {
			method,
			headers: {
				"api-key": options.apiKey,
				accept: "application/json",
				"content-type": "application/json",
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		});
		const text = await res.text();
		const json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
		if (!res.ok) {
			throw new NewsletterProviderError(
				`Brevo ${method} ${path}: ${res.status} ${String(json.message ?? text)}`,
			);
		}
		return json;
	};

	return {
		id: "brevo",
		unsubscribeUrl: "{{ unsubscribe }}",
		async syncContact(contact, subscribed) {
			if (subscribed) {
				// Creates or updates the contact; clears a blocklisting from an earlier
				// unsubscribe link, since the person opted in again on the site.
				await call("POST", "/contacts", {
					email: contact.email,
					attributes: {
						FIRSTNAME: contact.firstName,
						LASTNAME: contact.lastName,
					},
					listIds: [options.listId],
					emailBlacklisted: false,
					updateEnabled: true,
				});
				return;
			}
			try {
				await call(
					"POST",
					`/contacts/lists/${options.listId}/contacts/remove`,
					{ emails: [contact.email] },
				);
			} catch (error) {
				// Never on the list (or no contact at all): nothing to remove.
				if (
					error instanceof NewsletterProviderError &&
					/: (400|404) /.test(error.message)
				) {
					return;
				}
				throw error;
			}
		},
		async sendCampaign(campaign) {
			const created = await call("POST", "/emailCampaigns", {
				name: campaign.name,
				subject: campaign.subject,
				previewText: campaign.preheader || undefined,
				sender: { name: campaign.senderName, email: campaign.senderEmail },
				htmlContent: campaign.html,
				recipients: { listIds: [options.listId] },
			});
			const id = String(created.id);
			await call("POST", `/emailCampaigns/${id}/sendNow`);
			return { ref: id };
		},
	};
}
