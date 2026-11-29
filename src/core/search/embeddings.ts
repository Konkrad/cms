import { env } from "~/env";

/**
 * Turns text into vectors for the search (server-only). The default runs the model named by
 * `SEARCH_EMBEDDING_MODEL` locally with transformers.js (ONNX, downloaded once into
 * `SEARCH_MODEL_CACHE_DIR`); no text leaves the server. Vectors are normalized, so cosine
 * distance ranks them. Without a model the search uses words only.
 */
export interface Embedder {
	/** Stored with each vector, so a new model re-indexes everything. */
	model: string;
	/** One vector per text; `query` for a search, `passage` for an indexed item. */
	embed(texts: string[], kind: "query" | "passage"): Promise<Float32Array[]>;
}

/** Characters of an item passed to the model (it reads at most ~512 tokens anyway). */
export const EMBED_MAX_CHARS = 2000;

let override: Embedder | null | undefined;
let loaded: Promise<Embedder> | null = null;

/** Tests: a fake embedder, `null` for none (words only), `undefined` for the default again. */
export function setEmbedder(embedder: Embedder | null | undefined): void {
	override = embedder;
}

async function loadTransformers(model: string): Promise<Embedder> {
	const { pipeline, env: hf } = await import("@huggingface/transformers");
	hf.cacheDir = env.SEARCH_MODEL_CACHE_DIR;
	const extract = await pipeline("feature-extraction", model, { dtype: "q8" });
	// E5 models are trained with these prefixes.
	const e5 = /e5/i.test(model);
	return {
		model,
		async embed(texts, kind) {
			const vectors: Float32Array[] = [];
			for (const text of texts) {
				const input = `${e5 ? `${kind}: ` : ""}${text.slice(0, EMBED_MAX_CHARS)}`;
				const output = await extract(input, {
					pooling: "mean",
					normalize: true,
				});
				vectors.push(Float32Array.from(output.data as Float32Array));
			}
			return vectors;
		},
	};
}

/** The embedder in use, or null (no model configured). The model loads on first use. */
export async function getEmbedder(): Promise<Embedder | null> {
	if (override !== undefined) return override;
	const model = env.SEARCH_EMBEDDING_MODEL.trim();
	if (!model) return null;
	loaded ??= loadTransformers(model).catch((error) => {
		// A failed download is tried again on the next call.
		loaded = null;
		throw error;
	});
	return loaded;
}

/** A vector as stored (float32 little endian, the format of sqlite-vec). */
export function vectorToBlob(vector: Float32Array): Buffer {
	return Buffer.from(vector.buffer, vector.byteOffset, vector.byteLength);
}
