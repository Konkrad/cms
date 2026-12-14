import { describe, expect, it } from "vitest";
import { isEmailDomainBlocked } from "~/core/auth/email-domains";

describe("isEmailDomainBlocked", () => {
	const blocked = ["edu", "tum.de"];

	it("blocks a listed domain and its subdomains", () => {
		expect(isEmailDomainBlocked("a@tum.de", blocked)).toBe(true);
		expect(isEmailDomainBlocked("a@in.tum.de", blocked)).toBe(true);
		expect(isEmailDomainBlocked("a@mit.edu", blocked)).toBe(true);
	});

	it("matches whole labels only, case-insensitively", () => {
		expect(isEmailDomainBlocked("a@mytum.de", blocked)).toBe(false);
		expect(isEmailDomainBlocked("a@education.org", blocked)).toBe(false);
		expect(isEmailDomainBlocked("A@In.TUM.de", blocked)).toBe(true);
	});

	it("blocks nothing with an empty list", () => {
		expect(isEmailDomainBlocked("a@mit.edu", [])).toBe(false);
	});
});
