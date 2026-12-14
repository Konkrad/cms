/**
 * Core → theme contract for the viewer's own pages: their personal home (`/profile`) and their
 * settings (`/profile/settings`). Their profile page as members see it (`/users/<id>`) is `~/contracts/users`.
 */
import type {
	MyThingsData,
	NotificationSetting,
	PersonalUpdate,
} from "~/contracts/notifications";
import type { StreamItemData } from "~/contracts/stream";
import type { BirthPeriodChoice, ProfileFieldData } from "~/contracts/users";

/** The frame of the viewer's own pages: their tabs and their profile page. */
export interface ProfileFrameData {
	/** Their profile page as members see it. */
	profilePageUrl: string;
	/** The active modules' personal pages ("My tickets"), between home and settings. */
	moduleTabs: { label: string; url: string }[];
}

export interface PersonalHomeData {
	firstName: string;
	frame: ProfileFrameData;
	things: MyThingsData;
	/** The newest updates (in-site copies of the viewer's notifications). */
	updates: PersonalUpdate[];
	/** The newest notes and articles of the viewer's communities. */
	news: StreamItemData[];
}

export interface ProfileSettingsData {
	// Shown to members on the profile page.
	name: string;
	familyName: string;
	city: string | null;
	country: string | null;
	countryCode: string | null;
	profilePictureUrl: string | null;
	frame: ProfileFrameData;
	/** The person's own profile fields (#147): all their marked onboarding answers. */
	profileFields: ProfileFieldData[];
	/** Where they change those answers; null without an onboarding form. */
	profileEditPath: string | null;
	// Private: only the viewer sees these.
	email: string | null;
	birthPeriod: BirthPeriodChoice | null;
	birthPeriodOptions: BirthPeriodChoice[];
	sex: string | null;
	submittedForms: {
		id: string;
		title: string;
		submittedAt: string;
		/** The survey's page; null for workflow forms (no public page). */
		path: string | null;
	}[];
	notificationSettings: NotificationSetting[];
}
