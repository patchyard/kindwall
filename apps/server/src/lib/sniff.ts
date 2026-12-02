import type { ImageMimeType, VideoMimeType } from "@kindwall/shared";

/**
 * Identifies uploads by their first bytes rather than trusting the browser's Content-Type or
 * the file name. Anything that isn't one of the listed formats is refused.
 */
export function imageType(bytes: Buffer): ImageMimeType | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG)) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("latin1", 0, 4) === "RIFF" &&
    bytes.toString("latin1", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export function videoType(bytes: Buffer): VideoMimeType | null {
  // WebM (and Matroska) files start with the EBML header.
  if (bytes.length >= 4 && bytes.readUInt32BE(0) === 0x1a45dfa3) return "video/webm";
  // MP4 and QuickTime: an `ftyp` box right after the 4-byte size.
  if (bytes.length >= 12 && bytes.toString("latin1", 4, 8) === "ftyp") return "video/mp4";
  return null;
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export const FILE_EXTENSIONS: Record<ImageMimeType | VideoMimeType, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "video/webm": "webm",
  "video/mp4": "mp4",
};
