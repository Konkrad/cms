import type { NewsletterProviderDefinition } from "~/core/newsletter/provider";
import { activeModules } from "./manifests";

/** Newsletter platforms of the ACTIVE modules (#40). */
export const activeNewsletterProviders: NewsletterProviderDefinition[] =
	activeModules.flatMap((m) => m.newsletterProviders ?? []);
