import type {
	useCancelMembership,
	useJoinMembership,
	useResumeMembership,
} from "~/modules/membership-fees/actions";

/** Where the viewer stands with the membership fee. */
export type MembershipFeeState =
	/** No subscription: they can join. */
	| "join"
	/** They hold the tier already without paying the fee (set by an admin, a qualification). */
	| "member"
	/** Their subscription renews. */
	| "active"
	/** They canceled it: it runs until `endsOn`, then ends. */
	| "canceling"
	/** A renewal could not be charged; the provider tries again. */
	| "past_due";

/** The membership fee page (`/membership`, #125): the viewer's own data only. */
export interface MembershipFeePageData {
	/** The fee per interval, formatted ("€60.00"). */
	fee: string;
	interval: "month" | "year";
	/** The tier the fee pays for, in the site's language. */
	tierLabel: string;
	state: MembershipFeeState;
	/** When their subscription started, formatted. */
	since: string | null;
	/** Canceled: when it ends, formatted. */
	endsOn: string | null;
	/** Back from the payment page (`?payment=`): how that checkout stands. */
	returned: "waiting" | "done" | "failed" | null;
}

export type JoinMembershipAction = ReturnType<typeof useJoinMembership>;
export type CancelMembershipAction = ReturnType<typeof useCancelMembership>;
export type ResumeMembershipAction = ReturnType<typeof useResumeMembership>;
