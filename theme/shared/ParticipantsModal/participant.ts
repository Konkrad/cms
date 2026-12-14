/** A person in a list of who takes part or belongs (event participants, scope members). */
export interface ParticipantData {
	id: string;
	name: string;
	familyName: string;
	profilePictureSmall: string | null;
	groupLabel?: string | null;
	city?: string | null;
	country?: string | null;
	profileUrl?: string | null;
}
