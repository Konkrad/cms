import { defineModule, t } from "~/core";
import marketingSchema from "./schema";
import { marketingSettings } from "./settings";

export const marketingModule = defineModule({
	id: "marketing",
	schema: marketingSchema,
	settings: marketingSettings,
	// One page for the organisation: pieces, and the site's notes and articles beside them.
	admin: {
		sections: [
			{
				path: "marketing",
				label: t("marketing.module.marketing"),
				group: "daily",
				order: 35,
				scopes: "root",
			},
		],
	},
	// Videos uploaded on the Marketing page (pictures go to core's public/articles/).
	uploads: [{ prefix: "public/marketing/", minRole: "admin" }],
	// Sends the posts that are due (the website itself, other channels through n8n).
	schedules: [
		{
			id: "publish",
			every: "1m",
			run: async (ctx) => (await import("./publish")).publishDue(ctx),
		},
	],
});
