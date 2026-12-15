/**
 * Image Upload API Endpoint (streaming-only)
 *
 * POST /api/images
 * - Expects a raw streaming file in the request body (no multipart). Use `x-upload-path` header
 *   to indicate the S3 key prefix (e.g. `private/events/{eventId}/photos`), and for a module
 *   prefix `x-upload-scope` (the admin page's `[scope]` segment, sent by `ImageUploader`).
 *   Allowed: core's prefixes and the active modules' manifest `uploads` (`authorizeUpload`).
 * - Choose processing with `x-pipeline` header (e.g. `gallery`, `original`, `profile-picture`).
 *   If `pipeline=gallery` the server uploads a gallery variant AND also generates/uploads a thumbnail.
 *   For other pipelines only a single variant is produced.
 * - All image outputs are converted to WebP. `x-pipeline: video` stores an MP4, MOV or WebM video as
 *   uploaded (no processing), at most `VIDEO_UPLOAD_MAX_MB`.
 *
 * GET /api/images
 * - Returns available processing pipelines
 *
 * Returns:
 * - 200: JSON containing `filePath` and for private objects presigned URLs (or endpoint URL when configured)
 * - 400 / 403 / 500 accordingly
 */

import type { RequestHandler } from "@qwik.dev/router";
import crypto from "crypto";
import { requireAuth } from "~/core/auth/server-auth";
import { sanitizeSvg } from "~/core/content/svg-sanitize";
import {
	getPipeline,
	PROCESSING_PIPELINES,
	processAndUploadImage,
	processAndUploadVariants,
	uploadRawFile,
} from "~/core/media/image-processing.service";
import { generatePresignedGetUrl } from "~/core/media/secure-urls";
import { authorizeUpload } from "~/core/media/upload-access";
import { activeUploadRules } from "~/core/registry/uploads";
import { env } from "~/env";

/**
 * The `x-upload-path` header is fully client-controlled: reject traversal, absolute paths and
 * odd characters here; which paths may be written, and by whom, is `authorizeUpload`'s decision
 * (core's prefixes and the active modules' `uploads`).
 */
function sanitizeUploadPrefix(raw: string): string | null {
	const prefix = raw.replace(/\/$/, "");
	if (
		prefix.includes("..") ||
		prefix.startsWith("/") ||
		!/^[A-Za-z0-9._/-]+$/.test(prefix)
	) {
		return null;
	}
	return prefix;
}

const VIDEO_TYPES: Record<string, string> = {
	"video/mp4": "mp4",
	"video/quicktime": "mov",
	"video/webm": "webm",
};

/** Fails the upload once more than `max` bytes arrive (the length header is the client's word). */
function limitBytes(max: number) {
	let seen = 0;
	return new TransformStream<Uint8Array, Uint8Array>({
		transform(chunk, controller) {
			seen += chunk.byteLength;
			if (seen > max) controller.error(new Error("Video too large"));
			else controller.enqueue(chunk);
		},
	});
}

export const onPost: RequestHandler = async (event) => {
	// All image uploads require authentication
	const user = await requireAuth(event);
	const { request, query, json, error } = event;

	try {
		// Streaming-only uploads (no multipart): expect the raw file body to be the request body
		const bodyStream = request.body;
		if (!bodyStream) {
			throw error(400, "No file uploaded (expected streaming body)");
		}

		// Use provided upload path or fall back to configured S3 upload path
		const uploadPathHeader = (
			request.headers.get("x-upload-path") || ""
		).trim();
		let uploadPrefix = env.S3_UPLOAD_PATH;
		if (uploadPathHeader) {
			const sanitized = sanitizeUploadPrefix(uploadPathHeader);
			if (!sanitized) {
				throw error(400, "Invalid upload path");
			}
			const decision = await authorizeUpload(
				user,
				sanitized,
				request.headers.get("x-upload-scope")?.trim() || null,
				activeUploadRules,
			);
			if (decision === "unknown-prefix") {
				throw error(400, "Invalid upload path");
			}
			if (decision === "forbidden") {
				throw error(403, "Not authorized to upload to this location");
			}
			uploadPrefix = sanitized;
		}

		// Pipeline selection
		const pipelineName =
			(request.headers.get("x-pipeline") || "").trim() || "standard";

		// Video: stored as uploaded (no processing), only common types, size-capped.
		if (pipelineName === "video") {
			const contentType = (request.headers.get("content-type") || "")
				.split(";")[0]
				.trim();
			const extension = VIDEO_TYPES[contentType];
			if (!extension) throw error(400, "Expected an MP4, MOV or WebM video");
			const maxBytes = env.VIDEO_UPLOAD_MAX_MB * 1024 * 1024;
			const length = Number(request.headers.get("content-length"));
			if (!length || length > maxBytes) throw error(413, "Video too large");
			const result = await uploadRawFile(
				bodyStream.pipeThrough(limitBytes(maxBytes)),
				`${uploadPrefix}/${crypto.randomUUID()}.${extension}`,
				contentType,
			);
			json(200, {
				success: true,
				filePath: result.key,
				url: env.AWS_ENDPOINT
					? `${env.AWS_ENDPOINT}/${env.S3_BUCKET}/${result.key}`
					: await generatePresignedGetUrl(result.key, 60 * 60),
			});
			return;
		}
		let pipeline: ReturnType<typeof getPipeline>;
		try {
			pipeline = getPipeline(pipelineName);
		} catch (err) {
			throw error(400, err instanceof Error ? err.message : "Invalid pipeline");
		}

		const fileId = query.get("filename") || crypto.randomUUID();

		// SVG: sanitize then upload (no image processing)
		if (pipelineName === "svg") {
			const contentType =
				request.headers.get("content-type") || "image/svg+xml";
			if (!contentType.includes("svg")) {
				throw error(400, "Expected SVG content type for svg pipeline");
			}
			const raw = Buffer.from(
				await new Response(bodyStream).arrayBuffer(),
			).toString("utf8");
			const safe = sanitizeSvg(raw);
			if (!safe.trim())
				throw error(400, "Empty or invalid SVG after sanitization");
			const s3Key = `${uploadPrefix}/${fileId}.svg`;
			const result = await uploadRawFile(
				Buffer.from(safe, "utf8"),
				s3Key,
				"image/svg+xml",
			);
			const accessUrl = env.AWS_ENDPOINT
				? `${env.AWS_ENDPOINT}/${env.S3_BUCKET}/${result.key}`
				: await generatePresignedGetUrl(result.key, 60 * 60);
			json(200, { success: true, filePath: result.key, url: accessUrl });
			return;
		}

		// Profile picture: main → private (presigned), thumbnail → public (direct URL)
		if (pipelineName === "profile-picture") {
			const { gallery: picture, thumbnail: pictureSmall } =
				await processAndUploadVariants(
					bodyStream,
					PROCESSING_PIPELINES.profilePicture,
					PROCESSING_PIPELINES.thumbnail,
					"private/profile-pictures",
					fileId,
					"public/profile-pictures",
				);

			const accessUrl = await generatePresignedGetUrl(picture.key, 60 * 60);

			json(200, {
				success: true,
				filePath: picture.key,
				thumbnailPath: pictureSmall.key,
				url: accessUrl,
			});
			return;
		}

		if (pipelineName === "gallery") {
			const { gallery, thumbnail } = await processAndUploadVariants(
				bodyStream,
				pipeline,
				PROCESSING_PIPELINES.thumbnail,
				uploadPrefix,
				fileId,
			);

			// Build access URL
			const galleryUrl = env.AWS_ENDPOINT
				? `${env.AWS_ENDPOINT}/${env.S3_BUCKET}/${gallery.key}`
				: await generatePresignedGetUrl(gallery.key, 60 * 60);

			json(200, {
				success: true,
				filePath: gallery.key,
				url: galleryUrl,
			});
			return;
		}

		// Single-variant pipeline
		const result = await processAndUploadImage(
			bodyStream,
			pipeline,
			`${uploadPrefix}/${fileId}.${pipeline.outputFormat}`,
		);

		// Decide access URL: use endpoint when available and object is not private; otherwise presign
		const isPrivate = uploadPrefix.includes("private");
		const accessUrl =
			env.AWS_ENDPOINT && !isPrivate
				? `${env.AWS_ENDPOINT}/${env.S3_BUCKET}/${result.key}`
				: await generatePresignedGetUrl(result.key, 60 * 60);

		json(200, {
			success: true,
			filePath: result.key,
			url: accessUrl,
		});
		return;
	} catch (err) {
		console.error("images.onPost error:", err);
		json(500, { success: false, error: "Upload failed" });
	}
};

export const onGet: RequestHandler = async (event) => {
	const pipelines = Object.entries(PROCESSING_PIPELINES).map(
		([key, pipeline]) => ({
			name: key,
			format: pipeline.outputFormat,
			quality: pipeline.quality,
		}),
	);

	event.json(200, {
		success: true,
		data: { pipelines },
	});
};
