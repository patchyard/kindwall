import type { FieldMode, SpaceMode } from "@kindwall/shared";

/** "Job title" or "Job title (optional)", in the space's own words. */
export function fieldLabel(text: string, mode: FieldMode, optionalWord: string): string {
  return mode === "optional" ? `${text} (${optionalWord})` : text;
}

/** Which parts of the form are showing for a space's format and the chosen tab. */
export function visibleParts(mode: SpaceMode, tab: "text" | "video") {
  return {
    text: mode === "text" || (mode === "both" && tab === "text"),
    video: mode === "video" || (mode === "both" && tab === "video"),
  };
}

export interface RecordedVideo {
  blob: Blob;
  seconds: number;
  filename: string;
}

/**
 * Turns the collection form into the multipart body the server expects: the form token,
 * consent as "true", the rating, and either the text or the video, never a stale one.
 */
export function buildSubmission(
  form: FormData,
  options: {
    formToken: string;
    rating: number | null;
    parts: { text: boolean; video: boolean };
    video: RecordedVideo | null;
  },
): FormData {
  const data = new FormData();
  for (const [key, value] of form.entries()) {
    if (value instanceof File) {
      if (value.size > 0) data.append(key, value);
    } else if (value.trim() !== "" || key === "website") {
      data.append(key, value);
    }
  }
  data.set("formToken", options.formToken);
  if (form.get("consent")) data.set("consent", "true");
  else data.delete("consent");
  if (options.rating) data.set("rating", String(options.rating));
  if (!options.parts.text) data.delete("body");
  if (options.parts.video && options.video) {
    data.set("video", options.video.blob, options.video.filename);
    data.set("videoSeconds", String(Math.round(options.video.seconds)));
  }
  return data;
}
