/**
 * Generation counter of the hand-entered redirects' in-memory cache. Writes on this process's
 * own connection do not change SQLite's data_version, so every writer bumps this instead; kept
 * apart from the service so the automatic redirects can bump it without an import cycle.
 */
let generation = 0;

export const manualRedirectsGeneration = () => generation;

export function invalidateManualRedirects(): void {
	generation++;
}
