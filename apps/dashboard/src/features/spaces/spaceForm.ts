import {
  DEFAULT_FORM_LABELS,
  type AutoApproveRule,
  type FieldMode,
  type FormLabelKey,
  type Space,
  type SpaceMode,
  type SpaceSettingsInput,
} from "@kindwall/shared";

/** The space editor's working copy: everything as the inputs hold it. */
export interface SpaceForm {
  name: string;
  slug: string;
  headline: string;
  message: string;
  questions: [string, string, string];
  mode: SpaceMode;
  maxVideoSeconds: number;
  fieldRating: FieldMode;
  fieldPhoto: FieldMode;
  fieldTitle: FieldMode;
  fieldEmail: FieldMode;
  fieldWebsite: FieldMode;
  labels: Record<FormLabelKey, string>;
  brandColor: string;
  consentText: string;
  thankYouMessage: string;
  redirectUrl: string;
  autoApprove: AutoApproveRule;
  notifyByEmail: boolean;
  webhookUrl: string;
  isOpen: boolean;
}

export const LABEL_KEYS = Object.keys(DEFAULT_FORM_LABELS) as FormLabelKey[];

/** What each piece of form text is, in the editor's words. */
export const LABEL_NAMES: Record<FormLabelKey, string> = {
  body: "Testimonial box",
  bodyPlaceholder: "Testimonial box placeholder",
  rating: "Rating",
  name: "Name",
  title: "Job title",
  company: "Company",
  email: "Email",
  emailHint: "Note under email",
  website: "Website",
  photo: "Photo",
  video: "Video",
  videoHint: "Note under video",
  orText: "Switch to writing",
  submit: "Send button",
  optional: "The word “optional”",
};

export function spaceToForm(space: Space): SpaceForm {
  const labels = Object.fromEntries(
    LABEL_KEYS.map((key) => [key, space.labels[key] ?? ""]),
  ) as Record<FormLabelKey, string>;
  return {
    name: space.name,
    slug: space.slug,
    headline: space.headline,
    message: space.message,
    questions: [space.questions[0] ?? "", space.questions[1] ?? "", space.questions[2] ?? ""],
    mode: space.mode,
    maxVideoSeconds: space.maxVideoSeconds,
    fieldRating: space.fieldRating,
    fieldPhoto: space.fieldPhoto,
    fieldTitle: space.fieldTitle,
    fieldEmail: space.fieldEmail,
    fieldWebsite: space.fieldWebsite,
    labels,
    brandColor: space.brandColor,
    consentText: space.consentText,
    thankYouMessage: space.thankYouMessage,
    redirectUrl: space.redirectUrl ?? "",
    autoApprove: space.autoApprove,
    notifyByEmail: space.notifyByEmail,
    webhookUrl: space.webhookUrl ?? "",
    isOpen: space.isOpen,
  };
}

/** The request body for PUT /api/spaces/:id. Blank optional values become null or are dropped. */
export function formToSettings(form: SpaceForm): SpaceSettingsInput {
  const labels: Partial<Record<FormLabelKey, string>> = {};
  for (const key of LABEL_KEYS) {
    const value = form.labels[key].trim();
    if (value) labels[key] = value;
  }
  return {
    name: form.name,
    slug: form.slug,
    headline: form.headline,
    message: form.message,
    questions: form.questions.map((q) => q.trim()).filter(Boolean),
    mode: form.mode,
    maxVideoSeconds: form.maxVideoSeconds,
    fieldRating: form.fieldRating,
    fieldPhoto: form.fieldPhoto,
    fieldTitle: form.fieldTitle,
    fieldEmail: form.fieldEmail,
    fieldWebsite: form.fieldWebsite,
    labels,
    brandColor: form.brandColor,
    consentText: form.consentText,
    thankYouMessage: form.thankYouMessage,
    redirectUrl: form.redirectUrl.trim() || null,
    autoApprove: form.autoApprove,
    notifyByEmail: form.notifyByEmail,
    webhookUrl: form.webhookUrl.trim() || null,
    isOpen: form.isOpen,
  };
}

/** Maps a server field error like "questions.1" or "labels.submit" to the input that shows it. */
export function errorFor(fields: Record<string, string>, ...names: string[]): string | undefined {
  for (const name of names) {
    if (fields[name]) return fields[name];
    const nested = Object.keys(fields).find((key) => key.startsWith(`${name}.`));
    if (nested) return fields[nested];
  }
  return undefined;
}
