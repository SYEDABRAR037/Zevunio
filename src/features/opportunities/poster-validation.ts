import "server-only";

import sharp, { type Metadata } from "sharp";

export const MAX_OPPORTUNITY_POSTER_BYTES = 5 * 1024 * 1024;
const MAX_POSTER_PIXELS = 20_000_000;

export class OpportunityPosterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpportunityPosterError";
  }
}

export async function sanitizeOpportunityPoster(input: Uint8Array) {
  if (input.byteLength === 0 || input.byteLength > MAX_OPPORTUNITY_POSTER_BYTES) {
    throw new OpportunityPosterError("Choose a poster smaller than 5 MB.");
  }

  const image = sharp(input, { failOn: "error", limitInputPixels: MAX_POSTER_PIXELS, sequentialRead: true, animated: false });
  let metadata: Metadata;
  try {
    metadata = await image.metadata();
  } catch {
    throw new OpportunityPosterError("The selected file is not a readable image.");
  }
  if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) {
    throw new OpportunityPosterError("Choose a JPEG, PNG or WebP poster.");
  }
  if (!metadata.width || !metadata.height || metadata.width > 10_000 || metadata.height > 10_000
    || metadata.width * metadata.height > MAX_POSTER_PIXELS || (metadata.pages ?? 1) > 1) {
    throw new OpportunityPosterError("The poster dimensions are too large or unsupported.");
  }

  try {
    const { data, info } = await image.rotate()
      .resize({ width: 1800, height: 1200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    if (info.format !== "webp" || info.width > 1800 || info.height > 1200 || data.byteLength > MAX_OPPORTUNITY_POSTER_BYTES) {
      throw new OpportunityPosterError("The processed poster exceeds supported limits.");
    }
    return data;
  } catch (error) {
    if (error instanceof OpportunityPosterError) throw error;
    throw new OpportunityPosterError("The selected poster is malformed or could not be safely processed.");
  }
}
