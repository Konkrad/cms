import { routeAction$, z, zod$ } from "@qwik.dev/router";
import { requireModuleAdmin, t } from "~/core";
import { qualificationsService } from "../service";

export const useCreateType = routeAction$(
	async (data, event) => {
		// Root only (the section default): a type grants a site-wide membership tier.
		const { scope } = await requireModuleAdmin(event, {
			module: "qualifications",
		});
		await qualificationsService.createType({
			slug: data.slug,
			label: data.label,
			description: data.description,
			grantsMembershipTier: data.grantsMembershipTier,
			searchableByMembers: data.searchableByMembers === "on",
			scopeId: scope.id,
		});
		return { success: true };
	},
	zod$({
		slug: z.string().min(1),
		label: z.string().min(1),
		description: z.string().optional(),
		grantsMembershipTier: z.enum(["associated", "full"]),
		searchableByMembers: z.literal("on").optional(),
	}),
);

/** Lets members find people by this qualification, or stops it (people search). */
export const useSetTypeSearchable = routeAction$(
	async (data, event) => {
		await requireModuleAdmin(event, { module: "qualifications" });
		await qualificationsService.updateType(data.typeId, {
			searchableByMembers: data.searchable === "1",
		});
		return { success: true };
	},
	zod$({ typeId: z.string().uuid(), searchable: z.enum(["0", "1"]) }),
);

export const useDeleteType = routeAction$(
	async (data, event) => {
		await requireModuleAdmin(event, { module: "qualifications" });
		await qualificationsService.deleteType(data.typeId);
		return { success: true };
	},
	zod$({ typeId: z.string().uuid() }),
);

export const useGenerateToken = routeAction$(
	async (data, event) => {
		const { user } = await requireModuleAdmin(event, {
			module: "qualifications",
		});
		await qualificationsService.createToken(
			data.typeId,
			user.id,
			data.expiresInHours,
		);
		return { success: true };
	},
	zod$({
		typeId: z.string().uuid(),
		expiresInHours: z.coerce.number().int().min(1).max(72),
	}),
);

export const useRevokeToken = routeAction$(
	async (data, event) => {
		await requireModuleAdmin(event, { module: "qualifications" });
		await qualificationsService.revokeToken(data.tokenId);
		return { success: true };
	},
	zod$({ tokenId: z.string().uuid() }),
);
