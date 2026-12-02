import {
  DEFAULT_FORM_LABELS,
  type AutoApproveRule,
  type FormLabelKey,
  type FormLabels,
} from "./constants";

/** The form's labels with a space's overrides applied. */
export function resolveLabels(
  overrides: Partial<Record<FormLabelKey, string>> | null | undefined,
): FormLabels {
  const labels = { ...DEFAULT_FORM_LABELS } as FormLabels;
  for (const [key, value] of Object.entries(overrides ?? {})) {
    if (value && key in labels) labels[key as FormLabelKey] = value;
  }
  return labels;
}

/** Fills `{placeholders}` in a label, e.g. "Up to {seconds} seconds". */
export function fillLabel(label: string, values: Record<string, string | number>): string {
  return label.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

/** Whether a new testimonial skips review under a space's auto-approve rule. */
export function isAutoApproved(rule: AutoApproveRule, rating: number | null | undefined): boolean {
  if (rule === "all") return true;
  if (rule === "off" || rating === null || rating === undefined) return false;
  return rating >= Number(rule);
}
