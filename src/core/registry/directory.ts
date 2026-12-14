import type { DirectoryFilter } from "~/core/router/modules";
import { activeModules } from "./manifests";

/** The member directory's filters of the active modules (#148), in module order. */
export const directoryFilters = (): DirectoryFilter[] =>
	activeModules.flatMap((m) => m.directoryFilters ?? []);
