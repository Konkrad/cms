const ALPHABET = "234567abcdefghijklmnopqrstuvwxyz";

let last = 0;

/**
 * A record key in the AT Protocol TID format: 13 base32-sortable characters of microseconds
 * since the epoch (53 bits) and a random clock id (10 bits). Increasing within this process.
 */
export function nextTid(now = Date.now()): string {
	last = Math.max(now * 1000, last + 1);
	const clockId = Math.floor(Math.random() * 1024);
	let value = (BigInt(last) << 10n) | BigInt(clockId);
	let out = "";
	for (let i = 0; i < 13; i++) {
		out = ALPHABET[Number(value & 31n)] + out;
		value >>= 5n;
	}
	return out;
}

export const TID_PATTERN =
	/^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/;
