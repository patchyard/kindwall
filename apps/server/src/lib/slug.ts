import { suggestSlug } from "@kindwall/shared";
import { token } from "./crypto";

/**
 * A slug for a new space or wall: from its name, with a short random suffix when that's taken.
 * `taken` checks the database; the unique index still has the final say.
 */
export async function freeSlug(
  name: string,
  taken: (slug: string) => Promise<boolean>,
  fallback: string,
): Promise<string> {
  let base = suggestSlug(name);
  if (base.length < 3) base = fallback;
  base = base.slice(0, 44).replace(/-+$/, "");
  if (!(await taken(base))) return base;
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = `${base}-${suffix()}`;
    if (!(await taken(candidate))) return candidate;
  }
  return `${base}-${suffix()}${suffix()}`;
}

function suffix(): string {
  return token(6)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 4)
    .padEnd(4, "0");
}

/** Postgres unique-violation, e.g. two people claiming the same slug at once. */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  while (current && typeof current === "object") {
    if ((current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
