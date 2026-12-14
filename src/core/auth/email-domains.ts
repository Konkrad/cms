/**
 * Email domains that may not create an account (#61). An entry blocks the domain itself and
 * every subdomain, matched on whole labels: `edu` blocks `mit.edu`; `tum.de` blocks `tum.de` and
 * `in.tum.de` but not `mytum.de`. Case-insensitive.
 */
export function isEmailDomainBlocked(
	email: string,
	blockedDomains: readonly string[],
): boolean {
	const at = email.lastIndexOf("@");
	if (at < 0) return false;
	const domain = email
		.slice(at + 1)
		.trim()
		.toLowerCase()
		.replace(/\.$/, "");
	return blockedDomains.some(
		(blocked) => domain === blocked || domain.endsWith(`.${blocked}`),
	);
}
