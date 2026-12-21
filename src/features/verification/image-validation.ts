import sharp, { type Metadata } from "sharp";

export const MAX_VERIFICATION_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VERIFICATION_IMAGE_PIXELS = 20_000_000;
const MAX_IMAGE_DIMENSION = 10_000;

export class VerificationImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VerificationImageError";
  }
}

export async function sanitizeVerificationImage(input: Uint8Array) {
  if (input.byteLength === 0 || input.byteLength > MAX_VERIFICATION_IMAGE_BYTES) {
    throw new VerificationImageError("The image is empty or exceeds 5 MB.");
  }

  const image = sharp(input, {
    failOn: "error",
    limitInputPixels: MAX_VERIFICATION_IMAGE_PIXELS,
    sequentialRead: true,
    animated: false,
  });

  let metadata: Metadata;
  try {
    metadata = await image.metadata();
  } catch {
    throw new VerificationImageError("The selected file is not a readable image.");
  }

  if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) {
    throw new VerificationImageError("Choose a JPEG, PNG or WebP image.");
  }
  if (!metadata.width || !metadata.height || metadata.width > MAX_IMAGE_DIMENSION || metadata.height > MAX_IMAGE_DIMENSION) {
    throw new VerificationImageError("The image dimensions are not supported.");
  }
  if (metadata.width * metadata.height > MAX_VERIFICATION_IMAGE_PIXELS || (metadata.pages ?? 1) > 1) {
    throw new VerificationImageError("The image is too large or contains multiple frames.");
  }

  try {
    const { data, info } = await image
      .rotate()
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });

    if (info.width > MAX_IMAGE_DIMENSION || info.height > MAX_IMAGE_DIMENSION || data.byteLength > MAX_VERIFICATION_IMAGE_BYTES) {
      throw new VerificationImageError("The decoded image exceeds the supported limits.");
    }

    return { bytes: data, width: info.width, height: info.height };
  } catch (error) {
    if (error instanceof VerificationImageError) throw error;
    throw new VerificationImageError("The selected file is malformed or cannot be decoded.");
  }
}
