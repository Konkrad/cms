import { component$ } from "@qwik.dev/core";
import type { MembershipFeePageData } from "~/contracts/membership-fees";
import type { PageViews } from "~/core";
import { MembershipView } from "~theme/routes/membership/MembershipView";
import {
	useCancelMembership,
	useJoinMembership,
	useResumeMembership,
} from "./actions";

const MembershipPage = component$<{ data: MembershipFeePageData }>(
	({ data }) => {
		const join = useJoinMembership();
		const cancel = useCancelMembership();
		const resume = useResumeMembership();
		return (
			<MembershipView
				data={data}
				joinAction={join}
				cancelAction={cancel}
				resumeAction={resume}
			/>
		);
	},
);

export const membershipFeesViews: PageViews = {
	"membership-fees.page": { view: MembershipPage },
};
