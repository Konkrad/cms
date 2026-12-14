import { routeAction$, z, zod$ } from "@qwik.dev/router";
import { requireModuleAdmin, t } from "~/core";
import { qualificationsService } from "../service";

export const useCreateType = routeAction$(
	async (data, event) => {
		// Root only (the section default): a type grants a site-wide membership tier.
		const { scope } = await requireModuleAdmin(event, {
			module: "qualifications",
		});
		await qualificationsService.createType({ ...data, scopeId: scope.id });
		return { success: true };
	},
	zod$({
		slug: z.string().min(1),
		label: z.string().min(1),
		description: z.string().optional(),
		grantsMembershipTier: z.enum(["associated", "full"]),
		// Members may find holders in the member directory (#148).
		findableByMembers: z
			.string()
			.optional()
			.transform((v) => v === "on"),
	}),
);

/** Whether members may find a type's holders in the member directory (#148). */
export const useSetTypeFindable = routeAction$(
	async (data, event) => {
		await requireModuleAdmin(event, { module: "qualifications" });
		await qualificationsService.updateType(data.typeId, {
			findableByMembers: data.findable === "1",
		});
		return { success: true };
	},
	zod$({ typeId: z.string().uuid(), findable: z.enum(["0", "1"]) }),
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
