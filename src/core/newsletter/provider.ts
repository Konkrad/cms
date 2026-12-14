/**
 * A newsletter platform (#40): the bulk-mail service that keeps the subscriber list and sends
 * campaigns (Brevo in core; modules add others through the manifest's `newsletterProviders`).
 * Not the transactional mail of notifications.
 */
export interface NewsletterContact {
	email: string;
	firstName: string;
	lastName: string;
}

export interface NewsletterCampaign {
	/** Internal name on the platform (the issue's subject and id). */
	name: string;
	subject: string;
	preheader: string;
	html: string;
	senderEmail: string;
	senderName: string;
}

export interface NewsletterProvider {
	/** Stored with each sent issue (`brevo`). */
	id: string;
	/**
	 * What the email's unsubscribe link points to: the platform's merge tag, which it replaces
	 * with each recipient's own link (`{{ unsubscribe }}` for Brevo).
	 */
	unsubscribeUrl: string;
	/** Adds the person to the newsletter list, or takes them off it. Idempotent. */
	syncContact(contact: NewsletterContact, subscribed: boolean): Promise<void>;
	/** Sends the campaign to the whole list now; returns the platform's campaign id. */
	sendCampaign(campaign: NewsletterCampaign): Promise<{ ref: string }>;
}

/** What a module's manifest declares: `create` returns null while it is not configured. */
export interface NewsletterProviderDefinition {
	id: string;
	create: () => NewsletterProvider | null;
}

/** The platform answered with an error (shown on the issue / the subscriber row). */
export class NewsletterProviderError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "NewsletterProviderError";
	}
}
