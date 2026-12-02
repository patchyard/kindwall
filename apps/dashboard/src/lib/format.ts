import { ACTIVITY_LABELS } from "@kindwall/shared";

const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : timeFormat.format(date);
}

/** "3 pending", "1 wall". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Splits "launch, Pricing ,launch" into ["launch", "pricing"]. */
export function parseTags(input: string): string[] {
  return [
    ...new Set(
      input
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

/** `/inbox?next=…` must stay on this site: only plain paths are allowed. */
export function safeNextPath(next: string | null | undefined, fallback = "/inbox"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}

/** "testimonial.approved" → "Testimonial approved". */
export function describeAction(action: string): string {
  const known: Record<string, string> = ACTIVITY_LABELS;
  if (known[action]) return known[action];
  const words = action.replace(/[._]+/g, " ").trim();
  return words.charAt(0).toLowerCase() + words.slice(1);
}
