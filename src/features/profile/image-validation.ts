import sharp, { type Metadata } from "sharp";

export const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;

export class ProfilePhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProfilePhotoError";
  }
}

export async function sanitizeProfilePhoto(input: Uint8Array) {
  if (!input.byteLength || input.byteLength > MAX_PROFILE_PHOTO_BYTES) {
    throw new ProfilePhotoError("Choose an image smaller than 5 MB.");
  }
  const image = sharp(input, { failOn: "error", limitInputPixels: 20_000_000, sequentialRead: true, animated: false });
  let metadata: Metadata;
  try {
    metadata = await image.metadata();
  } catch {
    throw new ProfilePhotoError("This file is not a readable image.");
  }
  if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) {
    throw new ProfilePhotoError("Choose a JPEG, PNG or WebP image.");
  }
  if (!metadata.width || !metadata.height || metadata.width > 10_000 || metadata.height > 10_000
    || metadata.width * metadata.height > 20_000_000 || (metadata.pages ?? 1) > 1) {
    throw new ProfilePhotoError("This image is too large or has unsupported dimensions.");
  }
  try {
    const { data, info } = await image.rotate().resize(512, 512, { fit: "cover", position: "attention" })
      .flatten({ background: "#F5FAF8" }).jpeg({ quality: 88, mozjpeg: true }).toBuffer({ resolveWithObject: true });
    if (info.width !== 512 || info.height !== 512 || data.byteLength > 2 * 1024 * 1024) {
      throw new ProfilePhotoError("The processed image is outside the supported limits.");
    }
    return data;
  } catch (error) {
    if (error instanceof ProfilePhotoError) throw error;
    throw new ProfilePhotoError("This image could not be safely processed.");
  }
}
