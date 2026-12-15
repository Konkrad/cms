import { and, eq, isNotNull } from "drizzle-orm";
import { db, generateSecurePhotoUrl } from "~/core";
import {
	type EventPhoto,
	eventPhotos,
	type InsertEventPhoto,
	insertEventPhotoSchema,
} from "../schema/event-photos";
import { tickets } from "../schema/tickets";
import { attendanceService } from "./attendance";

export const photosService = {
	async create(data: InsertEventPhoto): Promise<EventPhoto> {
		const validated = insertEventPhotoSchema.parse(data);
		const [photo] = await db
			.insert(eventPhotos)
			.values(validated as any)
			.returning();
		return photo;
	},

	async getById(id: string): Promise<EventPhoto | undefined> {
		const result = await db.query.eventPhotos.findFirst({
			where: { id },
		});
		return result;
	},

	async getByEventId(
		eventId: string,
		options?: { limit?: number; offset?: number },
	): Promise<EventPhoto[]> {
		const { limit = 20, offset = 0 } = options || {};
		const results = await db.query.eventPhotos.findMany({
			where: { eventId },
			orderBy: { uploadedAt: "desc" },
			limit,
			offset,
		});
		return results;
	},

	async countByEventId(eventId: string): Promise<number> {
		const results = await db.query.eventPhotos.findMany({
			where: { eventId },
		});
		return results.length;
	},

	async delete(id: string): Promise<void> {
		await db.delete(eventPhotos).where(eq(eventPhotos.id, id));
	},

	/**
	 * Did this account take part (and may see the photos)? On a scanned ticket, as buyer or
	 * companion, joined through their link, or marked by an organiser.
	 */
	async checkUserAttendance(userId: string, eventId: string): Promise<boolean> {
		return attendanceService.hasAttended(eventId, userId);
	},

	/**
	 * The newest photos of an event with short-lived URLs, for the event page of someone who
	 * came; null for anyone else (photos are for the people who were there).
	 */
	async previewForAttendee(
		eventId: string,
		userId: string,
		limit: number,
	): Promise<{ photos: { id: string; url: string }[]; total: number } | null> {
		if (!(await this.checkUserAttendance(userId, eventId))) return null;
		const photos = await this.getByEventId(eventId, { limit });
		const expUnix = Math.floor(Date.now() / 1000) + 60 * 60;
		return {
			photos: await Promise.all(
				photos.map(async (photo) => ({
					id: photo.id,
					url: await generateSecurePhotoUrl(photo.filePath, expUnix),
				})),
			),
			total: await this.countByEventId(eventId),
		};
	},

	async generateSecureUrl(
		photoId: string,
		userId: string,
	): Promise<{ url: string; expiresAt: string } | null> {
		const photo = await this.getById(photoId);
		if (!photo) {
			return null;
		}

		// Check if user attended the event
		const hasAttended = await this.checkUserAttendance(userId, photo.eventId);
		if (!hasAttended) {
			return null;
		}

		// Generate secure URL valid for 1 hour
		const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
		const expUnix = Math.floor(Date.parse(expiresAt) / 1000);

		const url = await generateSecurePhotoUrl(photo.filePath, expUnix);

		return {
			url,
			expiresAt,
		};
	},

	async validatePhotoAccess(photoId: string, userId: string): Promise<boolean> {
		const photo = await this.getById(photoId);
		if (!photo) {
			return false;
		}

		return this.checkUserAttendance(userId, photo.eventId);
	},
};
