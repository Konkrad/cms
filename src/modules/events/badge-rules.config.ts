export type BadgeRuleConditionType =
	| "participation_total"
	| "participation_locationType"
	| "participation_group"
	| "participation_visibility";

export type BadgeRule = {
	slug: string;
	label: string;
	conditionType: BadgeRuleConditionType;
	conditionCount: number;
	conditionFilter?: string;
};

export const BADGE_RULES: BadgeRule[] = [
	{
		slug: "active-member",
		label: "Active Member",
		conditionType: "participation_total",
		conditionCount: 5,
	},
	{
		slug: "local-veteran",
		label: "Local Event Veteran",
		conditionType: "participation_locationType",
		conditionCount: 10,
		conditionFilter: "in-person",
	},
];
